import { requireAdminPage } from "@/lib/auth/admin";
import { bonusOverview, getBonusSettings } from "../../api/bonus";
import { bonusRulesText, earnMultiplier } from "../../shared/bonus-rules";
import { cn, formatPrice } from "@/lib/utils";
import { AdjustBonusForm, BonusRulesForm } from "./BonusForms";
import { StatGroup } from "@/components/admin/page-kit";

export const metadata = { title: "Bonus" };

const kr = (ore: number) => formatPrice(ore / 100);
const dateFormat = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short", timeZone: "Europe/Oslo" });

const KIND_LABELS: Record<string, string> = {
  earn: "Opptjent",
  use: "Brukt",
  refund: "Gitt tilbake",
  reverse: "Trukket tilbake",
  expire: "Utløpt",
  adjust: "Manuelt",
};


export default async function BonusPage() {
  await requireAdminPage();
  const [settings, overview] = await Promise.all([getBonusSettings(), bonusOverview()]);
  const campaignNow = earnMultiplier(settings) > 1;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6">
        <h1 className="text-3xl md:text-4xl">Bonus</h1>
        <p className="mt-1 text-sm text-foreground/70">
          Medlemmer tjener bonus på kjøp i nettbutikken og bruker den som rabatt i handlekurven.{" "}
          <span className={cn("font-medium", settings.enabled ? "text-ok" : "text-danger")}>
            {settings.enabled ? (campaignNow ? `På, med ${settings.campaign!.multiplier}× bonus nå` : "På") : "Av"}
          </span>
        </p>
      </div>

      <StatGroup
        items={[
          { label: "Ubrukt bonus", value: kr(overview.outstandingOre), note: `Hos ${overview.membersWithBalance} medlemmer` },
          { label: "Opptjent", value: kr(overview.earned30Ore), note: "Siste 30 dager" },
          { label: "Brukt", value: kr(overview.used30Ore), note: "Siste 30 dager" },
          {
            label: "Bonussats",
            value: settings.enabled ? `${new Intl.NumberFormat("nb-NO", { maximumFractionDigits: 1 }).format(settings.perThousandKr / 10)} %` : "–",
            note: "Av varene medlemmer kjøper",
          },
        ]}
      />

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_20rem]">
        <section className="glass-kort rounded-[22px] p-6" aria-labelledby="regler">
          <h2 id="regler" className="mb-4 font-serif text-2xl">Regler</h2>
          <BonusRulesForm initial={settings} />
        </section>
        <aside className="glass-kort rounded-[22px] p-6 text-sm">
          <h2 className="font-medium">Slik står det for kundene</h2>
          <ul className="mt-3 list-disc space-y-2 pl-4 text-foreground/75">
            {bonusRulesText(settings).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-foreground/60">
            Vises på kundeklubbsiden og Min konto. Ubrukt bonus er en forpliktelse: be regnskapsføreren om hvordan den skal føres. Brukt bonus er
            en rabatt, og er med i MVA-rapporten som det.
          </p>
        </aside>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="glass-kort rounded-[22px] p-6" aria-labelledby="manuelt">
          <h2 id="manuelt" className="font-serif text-2xl">Gi eller trekk bonus</h2>
          <p className="mb-4 mt-1 text-sm text-foreground/70">For eksempel for kjøp i klinikken, eller som plaster på såret.</p>
          <AdjustBonusForm />
        </section>
        <section className="glass-kort rounded-[22px] p-6" aria-labelledby="storst">
          <h2 id="storst" className="mb-3 font-serif text-2xl">Størst saldo</h2>
          {overview.top.length === 0 ? (
            <p className="text-sm text-foreground/60">Ingen har bonus ennå.</p>
          ) : (
            <ul className="divide-y text-sm">
              {overview.top.map((m) => (
                <li key={m.userId} className="flex justify-between gap-3 py-2">
                  <span className="min-w-0 truncate">
                    {m.name || m.email}
                    {m.name && <span className="block truncate text-xs text-foreground/60">{m.email}</span>}
                  </span>
                  <span className="shrink-0 tabular-nums">{kr(m.balanceOre)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="glass-kort rounded-[22px] mt-6 overflow-x-auto" aria-labelledby="siste">
        <h2 id="siste" className="border-b px-5 py-3 font-medium">Siste bevegelser</h2>
        {overview.recent.length === 0 ? (
          <p className="px-5 py-6 text-sm text-foreground/60">Ingen ennå.</p>
        ) : (
          <table className="w-full min-w-[36rem] text-sm">
            <tbody>
              {overview.recent.map((r) => (
                <tr key={r.id} className="border-t first:border-t-0">
                  <td className="whitespace-nowrap px-5 py-2.5 text-foreground/60">{dateFormat.format(r.createdAt)}</td>
                  <td className="py-2.5 pl-3">{r.name || r.email || "Slettet konto"}</td>
                  <td className="py-2.5 pl-3 text-foreground/70">
                    {KIND_LABELS[r.kind] ?? r.kind}
                    {r.note && <span className="text-foreground/50"> · {r.note}</span>}
                  </td>
                  <td className={cn("px-5 py-2.5 text-right tabular-nums", r.amountOre > 0 ? "text-emerald-700" : "")}>
                    {r.amountOre > 0 ? "+" : "−"}
                    {kr(Math.abs(r.amountOre))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
