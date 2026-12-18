import { StatGroup } from "@/components/admin/page-kit";
import { ownVisits } from "@/lib/admin/visits";
import { cn } from "@/lib/utils";

// Admin → Statistikk → Besøk, from the site's own counting (src/lib/admin/visits.ts), not Google
// Analytics (Ryan 2026-11-27): every visitor, without cookies.

const number = new Intl.NumberFormat("nb-NO");
const dayFormat = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short", timeZone: "UTC" });
const DEVICES: Record<string, string> = { mobile: "Mobil", mobil: "Mobil", desktop: "PC", pc: "PC", tablet: "Nettbrett", nettbrett: "Nettbrett" };
const countries = new Intl.DisplayNames(["nb"], { type: "region" });
const country = (code: string) => {
  try {
    return countries.of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
};

/** «+12 %» against the period before, or nothing when there was nothing to compare with */
function change(now: number, before: number): string | undefined {
  if (!before) return undefined;
  const p = Math.round(((now - before) / before) * 100);
  return `${p > 0 ? "+" : ""}${number.format(p)} % mot perioden før`;
}

function BarList({ title, items, unit }: { title: string; items: { name: string; value: number }[]; unit: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <section className="glass-kort rounded-[22px] p-5 text-sm">
      <h3 className="mb-3 font-medium">{title}</h3>
      {items.length === 0 ? (
        <p className="text-foreground/60">Ingen besøk ennå.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <li key={item.name}>
              <div className="flex justify-between gap-3">
                <span className="truncate" title={item.name}>
                  {item.name}
                </span>
                <span className="shrink-0 tabular-nums text-foreground/70">
                  {number.format(item.value)} <span className="sr-only">{unit}</span>
                </span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-secondary" aria-hidden>
                <div className="h-full rounded-full bg-primary/70" style={{ width: `${(item.value / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default async function OwnVisits({ days }: { days: number }) {
  const v = await ownVisits(days);
  const maxDay = Math.max(1, ...v.daily.map((d) => d.visits));
  const named = (list: { key: string; value: number }[], name: (k: string) => string = (k) => k) => list.map((x) => ({ name: name(x.key), value: x.value }));
  return (
    <>
      <StatGroup
        items={[
          { label: "Besøk", value: number.format(v.totals.visits), note: v.comparable ? change(v.totals.visits, v.previous.visits) : undefined },
          { label: "Sidevisninger", value: number.format(v.totals.views), note: v.comparable ? change(v.totals.views, v.previous.views) : undefined },
          { label: "Sider per besøk", value: v.totals.visits ? number.format(Math.round((v.totals.views / v.totals.visits) * 10) / 10) : "–" },
        ]}
      />

      <section className="glass-kort rounded-[22px] mt-4 p-5 text-sm" aria-label="Besøk per dag">
        <h3 className="mb-3 font-medium">Besøk per dag</h3>
        <div className={cn("flex h-28 items-end", v.daily.length > 60 ? "gap-px" : "gap-1")}>
          {v.daily.map((d) => (
            <div
              key={d.date}
              title={`${dayFormat.format(new Date(`${d.date}T00:00:00Z`))}: ${number.format(d.visits)} besøk`}
              className={cn("flex-1 rounded-t-sm", d.visits ? "bg-primary/70 hover:bg-primary" : "bg-secondary")}
              style={{ height: d.visits ? `${Math.max(4, (d.visits / maxDay) * 100)}%` : "2px" }}
            />
          ))}
        </div>
        {v.daily.length > 0 && (
          <div className="mt-1 flex justify-between text-xs text-foreground/50">
            <span>{dayFormat.format(new Date(`${v.daily[0].date}T00:00:00Z`))}</span>
            <span>{dayFormat.format(new Date(`${v.daily[v.daily.length - 1].date}T00:00:00Z`))}</span>
          </div>
        )}
      </section>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <BarList title="Hvor de kommer fra" items={named(v.sources)} unit="besøk" />
        <BarList title="Mest besøkte sider" items={named(v.pages)} unit="sidevisninger" />
        <BarList title="Enheter" items={named(v.devices, (k) => DEVICES[k.toLowerCase()] ?? k)} unit="besøk" />
        <BarList title="Byer" items={named(v.cities, (k) => k.split("|")[0])} unit="besøk" />
        {v.countries.length > 1 && <BarList title="Land" items={named(v.countries, country)} unit="besøk" />}
      </div>

      <p className="mt-4 text-xs text-foreground/60">
        Tellingen er anonym og gjelder alle besøkende, også de som avslår informasjonskapsler: nettsiden teller sider, hvor besøket kom fra,
        enhet og omtrentlig sted, men ikke hvem som besøkte den.
      </p>
    </>
  );
}
