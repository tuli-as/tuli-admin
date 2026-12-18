// Moves a business's staff from fixed weekly hours to «Egne vakter» (docs/booking.md, «Tid»), without the booking
// going empty: the weekly hours become shifts for the coming weeks, which they then change on Timebestilling →
// Vakter. Dates that already have shifts are left alone. The weekly hours stay in the database, unused.
//
//   npx tsx --conditions=react-server scripts/vakter-fra-uke.ts <bedrift> [--uker 4]        shows what would be done
//   npx tsx --conditions=react-server scripts/vakter-fra-uke.ts <bedrift> [--uker 4] --ja   does it
//   (PLATFORM_ENV_FILE=.env.platform.local for production, with Ryan's yes; tulitest 2026-11-30)
import { and, eq, gte, inArray, lte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { addDays, osloParts, weekdayOf } from "@/lib/booking/time";
import { runWithTenant } from "@/lib/tenant/scope";

try {
  process.loadEnvFile(process.env.PLATFORM_ENV_FILE || ".env.local");
} catch {}

async function main() {
  const args = process.argv.slice(2);
  const id = args[0];
  if (!id || id.startsWith("--")) throw new Error("Bruk: vakter-fra-uke.ts <bedrift> [--uker 4] [--ja]");
  const go = args.includes("--ja");
  const weeksArg = args.indexOf("--uker");
  const weeks = weeksArg >= 0 ? Number(args[weeksArg + 1]) : 4;
  if (!Number.isInteger(weeks) || weeks < 1 || weeks > 12) throw new Error("--uker må være mellom 1 og 12.");

  await runWithTenant(id, async () => {
    const db = getDb();
    const staff = await db.select().from(schema.staff).where(and(eq(schema.staff.active, true), eq(schema.staff.schedule, "uke")));
    if (!staff.length) {
      console.log(`${id}: ingen aktive behandlere med fast uke. Ingenting å gjøre.`);
      return;
    }
    const today = osloParts(new Date()).date;
    const monday = addDays(today, 1 - weekdayOf(today));
    const last = addDays(monday, weeks * 7 - 1);
    const ids = staff.map((s) => s.id);
    const [hours, existing] = await Promise.all([
      db.select().from(schema.staffHours).where(inArray(schema.staffHours.staffId, ids)),
      db
        .select({ staffId: schema.staffShifts.staffId, day: schema.staffShifts.day })
        .from(schema.staffShifts)
        .where(and(inArray(schema.staffShifts.staffId, ids), gte(schema.staffShifts.day, monday), lte(schema.staffShifts.day, last))),
    ]);
    const taken = new Set(existing.map((e) => `${e.staffId}|${e.day}`));

    const rows: { staffId: number; day: string; startMin: number; endMin: number; createdBy: string }[] = [];
    for (const s of staff) {
      for (let day = monday; day <= last; day = addDays(day, 1)) {
        if (taken.has(`${s.id}|${day}`)) continue;
        for (const h of hours.filter((x) => x.staffId === s.id && x.weekday === weekdayOf(day))) {
          rows.push({ staffId: s.id, day, startMin: h.startMin, endMin: h.endMin, createdBy: "fra fast uke" });
        }
      }
    }
    console.log(`${id}: ${staff.map((s) => s.name).join(" og ")} får egne vakter. ${rows.length} vakter fra ${monday} til ${last}, fra ukedagstidene.`);
    for (const s of staff) console.log(`  ${s.name}: ${new Set(rows.filter((r) => r.staffId === s.id).map((r) => r.day)).size} dager`);
    if (!go) {
      console.log("Ingenting er endret. Kjør med --ja for å gjøre det.");
      return;
    }
    if (rows.length) await db.insert(schema.staffShifts).values(rows);
    await db.update(schema.staff).set({ schedule: "vakter" }).where(inArray(schema.staff.id, ids));
    console.log("Ferdig. Vaktene kan endres under Timebestilling → Vakter.");
  });
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
