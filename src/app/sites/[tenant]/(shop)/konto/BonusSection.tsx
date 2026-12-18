import Link from "next/link";
import { Coins } from "lucide-react";
import { bonusForCustomer, bonusHistory } from "@/plugins/club/api/bonus";
import { bonusRulesText, earnMultiplier } from "@/plugins/club/shared/bonus-rules";
import { formatPrice } from "@/lib/utils";
import { siteConstants } from "@/lib/tenant/site-constants";

// The member's bonus on Min konto: balance, what it came from, and the rules.

const dateFormat = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Oslo" });

const LABELS: Record<string, string> = {
  earn: "Opptjent",
  use: "Brukt",
  refund: "Gitt tilbake",
  reverse: "Trukket tilbake",
  expire: "Utløpt",
};

export default async function BonusSection({ userId }: { userId: string }) {
  const { BRAND_NAME } = await siteConstants();
  const [{ settings, balanceOre }, history] = await Promise.all([bonusForCustomer(userId), bonusHistory(userId, 15)]);
  if (!settings.enabled && balanceOre === 0) return null;
  const campaign = earnMultiplier(settings) > 1 ? settings.campaign : null;

  return (
    <section className="mb-10 rounded-2xl border bg-card p-6 shadow-sm" aria-labelledby="bonus">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="bonus" className="flex items-center gap-2 font-serif text-3xl">
            <Coins className="h-6 w-6 text-primary" aria-hidden /> Bonus
          </h2>
          <p className="mt-1 text-sm text-foreground/70">
            {settings.enabled ? "Brukes som rabatt i handlekurven." : "Bonus kan ikke brukes akkurat nå."}
          </p>
        </div>
        <p className="font-serif text-5xl tabular-nums">{formatPrice(balanceOre / 100)}</p>
      </div>

      {campaign && (
        <p className="mt-4 rounded-xl bg-secondary/70 px-4 py-2.5 text-sm">
          Nå får du {campaign.multiplier === 2 ? "dobbel" : `${campaign.multiplier} ganger`} bonus på alt du kjøper, til og med{" "}
          {dateFormat.format(new Date(`${campaign.to}T12:00:00Z`))}.{" "}
          <Link href="/produkter" className="font-medium underline underline-offset-2">
            Til nettbutikken
          </Link>
        </p>
      )}

      {history.length > 0 && (
        <ul className="mt-5 divide-y border-t text-sm">
          {history.map((r) => (
            <li key={r.id} className="flex items-baseline justify-between gap-3 py-2">
              <span className="min-w-0">
                <span className="font-medium">{r.kind === "adjust" ? `Fra ${BRAND_NAME}` : (LABELS[r.kind] ?? r.kind)}</span>
                {r.note && <span className="text-foreground/60"> · {r.note}</span>}
                <span className="block text-xs text-foreground/50">{dateFormat.format(r.createdAt)}</span>
              </span>
              <span className={`shrink-0 tabular-nums ${r.amountOre > 0 ? "text-[#4C5F44]" : ""}`}>
                {r.amountOre > 0 ? "+" : "−"}
                {formatPrice(Math.abs(r.amountOre) / 100)}
              </span>
            </li>
          ))}
        </ul>
      )}

      {settings.enabled && (
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer text-foreground/75 underline-offset-4 hover:underline">Slik fungerer bonusen</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-foreground/70">
            {bonusRulesText(settings).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
