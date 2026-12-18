import "server-only";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { addDays, osloParts, osloToUtc } from "@/lib/booking/time";
import { dato, definePluginTools, fail, kr, startOf, today, tool, when } from "../define-tools";
import { bookForBusiness, cancelForBusiness, findSlots, getBooking, getBookingService, listBookableServices, listCalendar, moveForBusiness, serviceLabel, staffForService } from "./api";

// Timebestillingen for AI-assistenter (docs/mcp.md): tjenestene, ledige tider og timene, og å bestille, flytte og
// avbestille med de samme funksjonene som admin (lib/manage.ts). Timer som er betalt på nett, avbestilles i admin.

const STATUS: Record<string, string> = {
  held: "venter på betaling",
  confirmed: "bestilt",
  completed: "møtt",
  no_show: "ikke møtt",
  cancelled: "avbestilt",
};

async function staffNames(): Promise<Map<number, string>> {
  const rows = await getDb().select({ id: schema.staff.id, name: schema.staff.name }).from(schema.staff);
  return new Map(rows.map((r) => [r.id, r.name]));
}

const tjenester = tool({
  name: "tjenester",
  title: "Tjenester som kan bestilles",
  description: "Tjenestene kundene kan bestille, med varighet, pris og hvem som utfører dem. Bruk tjeneste_id og behandler_id i ledige_tider og bestill_time.",
  scope: "timer:les",
  input: {},
  changes: false,
  async run() {
    const rows = await listBookableServices();
    const data = await Promise.all(
      rows.map(async ({ service, treatmentName }) => ({
        tjeneste_id: service.id,
        navn: serviceLabel(treatmentName, service.name),
        minutter: service.durationMin,
        pris_kr: kr(service.priceOre),
        behandlere: (await staffForService(service.id)).map((s) => ({ behandler_id: s.id, navn: s.name, tittel: s.title, minutter: s.durationMin ?? service.durationMin })),
      }))
    );
    return { ok: true, data: { tjenester: data } };
  },
});

const ledigeTider = tool({
  name: "ledige_tider",
  title: "Ledige tider",
  description: "Ledige starttider for en tjeneste fra og med én dato til og med en annen (høyst 14 dager), med de samme reglene som når kundene bestiller på nett (minste varsel, hvor langt fram). Tider er Oslo-tid.",
  scope: "timer:les",
  input: {
    tjeneste_id: z.number().int().positive(),
    fra: dato.describe("Første dato, ÅÅÅÅ-MM-DD"),
    til: dato.optional().describe("Siste dato, ÅÅÅÅ-MM-DD (standard: samme som fra)"),
    behandler_id: z.number().int().positive().optional().describe("Bare denne behandleren"),
  },
  changes: false,
  async run(args) {
    const til = args.til ?? args.fra;
    if (til < args.fra) return fail("til kan ikke være før fra.");
    if (til > addDays(args.fra, 13)) return fail("Høyst 14 dager om gangen.");
    const service = await getBookingService(args.tjeneste_id, { published: true });
    if (!service) return fail("Fant ikke tjenesten. Se tjenester.", { tjenesteId: args.tjeneste_id });
    const [slots, names] = await Promise.all([findSlots(service, args.fra, til, { staffId: args.behandler_id ?? null }), staffNames()]);
    return {
      ok: true,
      ider: { tjenesteId: service.id },
      data: {
        tjeneste_id: service.id,
        tider: slots.slice(0, 200).map((s) => ({ ...when(s.start), behandlere: s.staffIds.map((id) => ({ behandler_id: id, navn: names.get(id) ?? "" })) })),
        ...(slots.length > 200 ? { merk: `Viser de første 200 av ${slots.length}. Spør om færre dager.` } : {}),
      },
    };
  },
});

const timerForDag = tool({
  name: "timer_for_dag",
  title: "Timene en dag",
  description: "Timene som er bestilt en dag (standard i dag), med tid, tjeneste, behandler og status. Beskjeder fra kundene vises aldri.",
  scope: "timer:les",
  input: { dato: dato.optional().describe("ÅÅÅÅ-MM-DD (standard: i dag)") },
  changes: false,
  async run(args, caller) {
    const date = args.dato ?? today();
    const [rows, names] = await Promise.all([listCalendar(osloToUtc(date, 0), osloToUtc(addDays(date, 1), 0)), staffNames()]);
    const day = rows.filter((b) => osloParts(b.startsAt).date === date);
    return {
      ok: true,
      data: {
        dato: date,
        timer: day.map((b) => ({
          time_id: b.id,
          start: when(b.startsAt).klokkeslett,
          slutt: when(b.endsAt).klokkeslett,
          tjeneste: b.serviceName,
          behandler: names.get(b.staffId) ?? "",
          status: STATUS[b.status] ?? b.status,
          betalt_paa_nett: b.paidOre > 0,
          ...(caller.health ? {} : { kunde: b.customerName }),
        })),
      },
    };
  },
});

const bestillTime = tool({
  name: "bestill_time",
  title: "Bestill en time",
  description:
    "Bestiller en time for en kunde, betales i lokalet. Samme regler som bestilling på nett (bare ledige tider, minste varsel). Kunden får bekreftelse på e-post når e-post er oppgitt. Spør kunden eller brukeren før du bestiller.",
  scope: "timer:endre",
  input: {
    tjeneste_id: z.number().int().positive(),
    dato,
    klokkeslett: z.string().describe("TT:MM, Oslo-tid, en av tidene fra ledige_tider"),
    behandler_id: z.number().int().positive().optional().describe("Standard: den første ledige"),
    navn: z.string().trim().min(1).max(120),
    e_post: z.email().max(200).optional(),
    telefon: z.string().trim().max(30).optional(),
  },
  changes: true,
  async run(args, caller) {
    const service = await getBookingService(args.tjeneste_id, { published: true });
    if (!service) return fail("Fant ikke tjenesten. Se tjenester.", { tjenesteId: args.tjeneste_id });
    const start = startOf(args.dato, args.klokkeslett);
    if (typeof start === "string") return fail(start);
    const result = await bookForBusiness({
      service,
      staffId: args.behandler_id ?? null,
      start,
      customer: { name: args.navn, email: (args.e_post ?? "").toLowerCase(), phone: args.telefon ?? "", message: "" },
      source: "agent",
      createdBy: caller.actor,
      admin: false,
    });
    if ("error" in result) return fail(result.error, { tjenesteId: service.id });
    const data = await getBooking(result.booking.id);
    const names = await staffNames();
    return {
      ok: true,
      ider: { timeId: result.booking.id },
      data: {
        time_id: result.booking.id,
        ...when(start),
        tjeneste: service.name,
        behandler: data ? (names.get(data.booking.staffId) ?? "") : "",
        e_post_sendt: Boolean(args.e_post),
      },
    };
  },
});

const flyttTime = tool({
  name: "flytt_time",
  title: "Flytt en time",
  description: "Flytter en bestilt time til en ny dato og et nytt klokkeslett (Oslo-tid), hos samme eller en annen behandler. Kunden får e-post om den nye tiden. Spør først.",
  scope: "timer:endre",
  input: {
    time_id: z.number().int().positive(),
    dato,
    klokkeslett: z.string().describe("TT:MM, Oslo-tid"),
    behandler_id: z.number().int().positive().optional().describe("Standard: samme behandler"),
  },
  changes: true,
  async run(args) {
    const ider = { timeId: args.time_id };
    const data = await getBooking(args.time_id);
    if (!data) return fail("Fant ikke timen.", ider);
    if (data.booking.status !== "confirmed") return fail(`Timen er ${STATUS[data.booking.status] ?? data.booking.status}, og kan ikke flyttes her.`, ider);
    const start = startOf(args.dato, args.klokkeslett);
    if (typeof start === "string") return fail(start, ider);
    if (start <= new Date()) return fail("Den nye tiden har vært.", ider);
    const result = await moveForBusiness(args.time_id, start, args.behandler_id ?? data.booking.staffId);
    if ("error" in result) return fail(result.error, ider);
    return { ok: true, ider, data: { time_id: args.time_id, ...when(start), flyttet: true } };
  },
});

const avbestillTime = tool({
  name: "avbestill_time",
  title: "Avbestill en time",
  description:
    "Avbestiller en time som ikke er betalt på nett. Kunden får e-post om avbestillingen. Timer som er betalt med kort, Vipps eller gavekort, må avbestilles i admin, så pengene går riktig tilbake. Spør alltid først.",
  scope: "timer:endre",
  input: { time_id: z.number().int().positive() },
  changes: true,
  destructive: true,
  async run(args, caller) {
    const ider = { timeId: args.time_id };
    const data = await getBooking(args.time_id);
    if (!data) return fail("Fant ikke timen.", ider);
    const b = data.booking;
    if (b.status !== "confirmed") return fail(`Timen er ${STATUS[b.status] ?? b.status}, og kan ikke avbestilles her.`, ider);
    // No refunds from an assistant: a booking with money on it is cancelled in the admin
    if (b.paidOre > 0 || b.giftCardOre > 0 || b.vippsReference) return fail("Timen er betalt på nett. Avbestill den i admin, så pengene går tilbake.", ider);
    await cancelForBusiness(args.time_id, caller.actor);
    return { ok: true, ider, data: { time_id: args.time_id, avbestilt: true, e_post_sendt: Boolean(b.customerEmail) && b.startsAt > new Date() } };
  },
});

export default definePluginTools({ id: "booking", tools: [tjenester, ledigeTider, timerForDag, bestillTime, flyttTime, avbestillTime] });
