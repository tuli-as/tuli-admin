import { analyticsSummary, isAnalyticsDataConfigured, visitorsNow, type NamedCount } from "@/lib/google/analytics-data";
import { StatGroup } from "@/components/admin/page-kit";
import { isSearchConsoleConfigured, searchSummary, type SearchRow } from "@/lib/google/search-console";
import { serviceAccountEmail } from "@/lib/google/auth";
import { cn } from "@/lib/utils";

// Google Analytics and Search Console on Admin → Statistikk. Each loads on its own (Suspense in
// the page), so a slow answer from Google never holds up the shop's own numbers.

const number = new Intl.NumberFormat("nb-NO");
const pct = (share: number) => `${number.format(Math.round(share * 1000) / 10)} %`;
const dayFormat = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short", timeZone: "UTC" });


function SectionHeading({ source, right }: { source: string; right?: React.ReactNode }) {
  return (
    <div className="mb-4 flex min-h-8 flex-wrap items-center justify-between gap-2">
      <p className="text-sm text-foreground/60">{source}</p>
      {right}
    </div>
  );
}

function BarList({ title, items, unit, extraLabel }: { title: string; items: NamedCount[]; unit: string; extraLabel?: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <section className="glass-kort rounded-[22px] p-5 text-sm">
      <h3 className="mb-3 font-medium">{title}</h3>
      {items.length === 0 ? (
        <p className="text-foreground/60">Ingen data ennå.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <li key={item.name}>
              <div className="flex justify-between gap-3">
                <span className="truncate" title={item.name}>
                  {item.name}
                </span>
                <span className="shrink-0 tabular-nums text-foreground/70">
                  {number.format(item.value)}
                  {item.extra !== undefined && extraLabel && <span className="text-foreground/50"> · {number.format(item.extra)} {extraLabel}</span>}
                </span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-secondary" aria-hidden>
                <div className="h-full rounded-full bg-primary/70" style={{ width: `${(item.value / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="sr-only">Tallene er {unit}.</p>
    </section>
  );
}

function NotConnected({ what, steps }: { what: string; steps: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-dashed bg-card/60 p-5 text-sm">
      <p className="font-medium">{what} er ikke koblet til ennå</p>
      <div className="mt-1 text-foreground/70">{steps}</div>
    </section>
  );
}

async function Failed({ message, what }: { message: string; what: string }) {
  const email = (await serviceAccountEmail());
  return (
    <section className="rounded-2xl border border-danger/30 bg-card p-5 text-sm">
      <p className="font-medium text-danger">Kunne ikke hente fra {what}</p>
      <p className="mt-1 text-foreground/70">{message}</p>
      {email && (
        <p className="mt-2 text-foreground/70">
          Tjenestekontoen er <code className="rounded bg-secondary px-1.5 py-0.5 text-xs">{email}</code>.
        </p>
      )}
    </section>
  );
}

export async function AnalyticsSection({ days }: { days: number }) {
  const heading = (right?: React.ReactNode) => (
    <SectionHeading source="Google Analytics · bare besøkende som har godtatt informasjonskapsler" right={right} />
  );
  if (!(await isAnalyticsDataConfigured())) {
    return (
      <>
        {heading()}
        <NotConnected
          what="Google Analytics"
          steps="Legg inn GOOGLE_SERVICE_ACCOUNT_KEY og GA_PROPERTY_ID i Vercel, og gi tjenestekontoen lesetilgang i Analytics."
        />
      </>
    );
  }
  const [result, now] = await Promise.all([analyticsSummary(days), visitorsNow()]);
  if (!result.ok) {
    return (
      <>
        {heading()}
        <Failed what="Google Analytics" message={result.error} />
      </>
    );
  }
  const a = result.data;
  const maxDay = Math.max(1, ...a.daily.map((d) => d.visitors));
  return (
    <>
      {heading(
        now !== null && (
          <p className="flex items-center gap-2 rounded-full border bg-card px-3 py-1.5 text-sm">
            <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden />
            {number.format(now)} på siden nå
          </p>
        )
      )}
      <StatGroup
        items={[
          { label: "Besøkende", value: number.format(a.visitors), note: `${number.format(a.newVisitors)} nye` },
          { label: "Besøk (økter)", value: number.format(a.sessions) },
          { label: "Sidevisninger", value: number.format(a.pageViews), note: a.sessions ? `${number.format(Math.round((a.pageViews / a.sessions) * 10) / 10)} per besøk` : undefined },
          { label: "Engasjerte besøk", value: pct(a.engagementRate), note: "Ble 10 sek+, så 2+ sider eller kjøpte" },
        ]}
      />

      {a.daily.some((d) => d.visitors > 0) && (
        <section className="glass-kort rounded-[22px] mt-4 p-5 text-sm" aria-label="Besøkende per dag">
          <h3 className="mb-3 font-medium">Besøkende per dag</h3>
          <div className={cn("flex h-28 items-end", a.daily.length > 60 ? "gap-px" : "gap-1")}>
            {a.daily.map((d) => (
              <div
                key={d.date}
                title={`${dayFormat.format(new Date(`${d.date}T00:00:00Z`))}: ${number.format(d.visitors)}`}
                className={cn("flex-1 rounded-t-sm", d.visitors ? "bg-primary/70 hover:bg-primary" : "bg-secondary")}
                style={{ height: d.visitors ? `${Math.max(4, (d.visitors / maxDay) * 100)}%` : "2px" }}
              />
            ))}
          </div>
          <div className="mt-1 flex justify-between text-xs text-foreground/50">
            <span>{dayFormat.format(new Date(`${a.daily[0].date}T00:00:00Z`))}</span>
            <span>{dayFormat.format(new Date(`${a.daily[a.daily.length - 1].date}T00:00:00Z`))}</span>
          </div>
        </section>
      )}

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <BarList title="Hvor de kommer fra" items={a.channels} unit="besøk" />
        <BarList title="Kilder" items={a.sources} unit="besøk" />
        <BarList title="Mest besøkte sider" items={a.pages} unit="sidevisninger" extraLabel="besøkende" />
        <div className="grid gap-4">
          <BarList title="Enheter" items={a.devices} unit="besøkende" />
          <BarList title="Byer" items={a.cities} unit="besøkende" />
        </div>
      </div>
    </>
  );
}

function SearchTable({ title, rows, keyLabel }: { title: string; rows: SearchRow[]; keyLabel: string }) {
  return (
    <section className="glass-kort rounded-[22px] overflow-x-auto">
      <h3 className="border-b px-5 py-3 font-medium">{title}</h3>
      {rows.length === 0 ? (
        <p className="px-5 py-6 text-sm text-foreground/60">Ingen data ennå.</p>
      ) : (
        <table className="w-full min-w-[28rem] text-sm">
          <thead className="text-xs text-foreground/60">
            <tr>
              <th scope="col" className="px-5 py-2 text-left font-normal">{keyLabel}</th>
              <th scope="col" className="py-2 pl-3 text-right font-normal">Klikk</th>
              <th scope="col" className="py-2 pl-3 text-right font-normal">Visninger</th>
              <th scope="col" className="px-5 py-2 text-right font-normal">Plass</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-t">
                <td className="max-w-[16rem] truncate px-5 py-2" title={r.key}>{r.key}</td>
                <td className="py-2 pl-3 text-right tabular-nums">{number.format(r.clicks)}</td>
                <td className="py-2 pl-3 text-right tabular-nums">{number.format(r.impressions)}</td>
                <td className="px-5 py-2 text-right tabular-nums">{number.format(Math.round(r.position * 10) / 10)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export async function SearchSection({ days }: { days: number }) {
  const heading = <SectionHeading source="Search Console · alle søk, ligger et par dager etter" />;
  if (!(await isSearchConsoleConfigured())) {
    return (
      <>
        {heading}
        <NotConnected what="Search Console" steps="Legg inn GOOGLE_SERVICE_ACCOUNT_KEY i Vercel, og legg tjenestekontoen til som bruker i Search Console." />
      </>
    );
  }
  const result = await searchSummary(days);
  if (!result.ok) {
    return (
      <>
        {heading}
        <Failed what="Search Console" message={result.error} />
      </>
    );
  }
  const s = result.data;
  return (
    <>
      {heading}
      <StatGroup
        items={[
          { label: "Klikk fra Google", value: number.format(s.totals.clicks) },
          { label: "Visninger i søk", value: number.format(s.totals.impressions), note: "Ganger nettsiden ble vist i et søk" },
          { label: "Klikkrate", value: pct(s.totals.ctr) },
          { label: "Snittplassering", value: s.totals.position ? number.format(Math.round(s.totals.position * 10) / 10) : "–", note: "1 = øverst" },
        ]}
      />
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <SearchTable title="Hva folk søker på" rows={s.queries} keyLabel="Søk" />
        <SearchTable title="Sider som vises i søk" rows={s.pages} keyLabel="Side" />
      </div>
    </>
  );
}

export function SectionSkeleton() {
  return (
    <div aria-busy="true">
      <SectionHeading source="Henter fra Google …" />
      <div className="grid gap-3 sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-[6.5rem] animate-pulse rounded-2xl border bg-card" />
        ))}
      </div>
    </div>
  );
}
