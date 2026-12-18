import "server-only";
import { z } from "zod";
import { getTenant } from "@/lib/tenant/context";
import { osloParts } from "@/lib/booking/time";
import { listAllCustomers, listBookingCustomers } from "@/lib/admin/customers";
import { normalizeMobile } from "@/lib/phone";
import { fail, op, today, type Operation, type OpResult } from "@/plugins/define-tools";
import { PLUGIN_TOOLS } from "@/plugins/tools";
import type { KeyCaller } from "./keys";
import { logAgent } from "./log";
import { SCOPES } from "./scopes";

// What an AI assistant (MCP, src/lib/mcp/server.ts) and later the business's own website (API) can do at one
// business, with a key (docs/mcp.md). Each operation calls the functions the admin uses (booking, orders,
// customers, gift cards); none has rules of its own beyond what an assistant may not do: no payments or
// refunds, nothing from the journal or the till, and no free text from bookings (it can hold health
// information). At a health business (scopes.ts) names of customers are left out. Each function's own
// operations are in its plugin (src/plugins/<id>/tools.ts, docs/plugins.md phase 6); here are the business
// itself and its customers.

export type { Operation, OpResult } from "@/plugins/define-tools";

// --- Generelt ---

const bedriften = op({
  name: "bedriften",
  title: "Bedriften og nøkkelen",
  description: "Navnet på bedriften, hvilke funksjoner som er på, og hva denne nøkkelen har lov til. Start gjerne her.",
  scope: null,
  input: {},
  changes: false,
  async run(_args, caller) {
    const tenant = await getTenant();
    return {
      ok: true,
      data: {
        bedrift: tenant.settings.companyName || tenant.name,
        nettside: tenant.settings.siteUrl,
        funksjoner: Object.entries(tenant.modules)
          .filter(([, on]) => on)
          .map(([m]) => m),
        nokkel: caller.key.navn,
        tilganger: SCOPES.filter((s) => caller.scopes.includes(s.id)).map((s) => ({ id: s.id, hva: s.label })),
        tidssone: "Europe/Oslo",
        i_dag: today(),
        ...(caller.health ? { merk: "Helsebedrift: kundenes navn vises ikke, og kunder kan ikke slås opp." } : {}),
      },
    };
  },
});

// --- Kunder ---

const finnKunde = op({
  name: "finn_kunde",
  title: "Finn en kunde",
  description: "Slår opp én kunde på e-postadresse eller mobilnummer (nøyaktig treff, ikke søk på navn): navn, kontakt, antall ordrer og timer, og om de er med i kundeklubben.",
  scope: "kunder:les",
  notInHealth: true,
  input: {
    e_post: z.email().optional(),
    telefon: z.string().trim().max(30).optional(),
  },
  changes: false,
  async run(args) {
    const email = args.e_post?.trim().toLowerCase();
    const phone = args.telefon ? normalizeMobile(args.telefon) : null;
    if (!email && !phone) return fail(args.telefon ? "Mobilnummeret ser ikke riktig ut (8 siffer)." : "Oppgi e-post eller telefon.");
    const [customers, booked] = await Promise.all([listAllCustomers(), listBookingCustomers()]);
    const byPhone = phone ? booked.find((b) => normalizeMobile(b.phone) === phone) : undefined;
    const target = email ?? byPhone?.email;
    const row = target ? customers.find((c) => c.email.toLowerCase() === target) : undefined;
    if (!row) return fail("Fant ingen kunde med det.");
    const fromBookings = booked.find((b) => b.email === row.email.toLowerCase());
    return {
      ok: true,
      data: {
        navn: row.name,
        e_post: row.email,
        telefon: fromBookings?.phone ?? "",
        kunde_siden: row.createdAt ? osloParts(row.createdAt).date : null,
        i_kundeklubben: row.member,
        ordrer: row.orders,
        timer: row.bookings,
        kurs: row.courses,
      },
    };
  },
});

export const OPERATIONS: Operation[] = [bedriften, ...PLUGIN_TOOLS, finnKunde];

// To verktøy kan ikke ha samme navn: assistenten ville fått det ene og trodd det var det andre
const names = OPERATIONS.map((o) => o.name);
const twice = names.filter((n, i) => names.indexOf(n) !== i);
if (twice.length) throw new Error(`To verktøy har samme navn: ${twice.join(", ")}`);

/**
 * Runs an operation for a key, and logs it: the tool, ok or not, and the ids (log.ts). An unexpected error is
 * logged on the server without the arguments, and the assistant gets a short text.
 */
export async function runOperation(operation: Operation, rawArgs: unknown, caller: KeyCaller): Promise<OpResult> {
  const parsed = z.object(operation.input).safeParse(rawArgs ?? {});
  if (!parsed.success) {
    const result = fail(`Ugyldige verdier: ${parsed.error.issues.map((i) => `${i.path.join(".") || "inndata"}: ${i.message}`).join("; ")}`);
    await logAgent({ nokkelId: caller.key.id, verktoy: operation.name, ok: false, feil: "ugyldige verdier" });
    return result;
  }
  let result: OpResult;
  try {
    result = await operation.run(parsed.data, caller);
  } catch (error) {
    // Only the kind of error: a failed query's message carries its values (names, e-mail addresses)
    const code = (error as { code?: string; cause?: { code?: string } } | null)?.code ?? (error as { cause?: { code?: string } } | null)?.cause?.code;
    console.error("[agent] operation failed", { verktoy: operation.name, error: error instanceof Error ? error.name : "unknown", code });
    result = fail("Noe gikk galt hos Tuli. Prøv igjen litt senere.");
  }
  await logAgent({ nokkelId: caller.key.id, verktoy: operation.name, ok: result.ok, feil: result.ok ? "" : result.error, ider: result.ider });
  return result;
}
