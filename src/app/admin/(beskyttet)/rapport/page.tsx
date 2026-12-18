import Link from "@/components/admin/Link";
import { StatGroup } from "@/components/admin/page-kit";
import { Download, Info } from "lucide-react";
import { requireAdminPage } from "@/lib/auth/admin";
import { currentTermKey, parsePeriod, periodOptions, vatReport, type ReportSum } from "@/lib/admin/vat-report";
import { VAT_RATE, VAT_RATES, VAT_RETURN_CODES } from "@/lib/vat";
import { Button } from "@/components/ui/button";
import { cn, formatPrice } from "@/lib/utils";
import { getWords } from "@/lib/tenant/get-words";

export const metadata = { title: "MVA-rapport" };
export const dynamic = "force-dynamic";

const kr = (ore: number) => formatPrice(ore / 100);
/** A fee is a cost: shown with a minus; "–" when Stripe has not settled it yet */
const fee = (ore: number | null) => (ore == null ? "–" : ore === 0 ? kr(0) : `−${kr(ore)}`);
const dateFormat = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short", timeZone: "Europe/Oslo" });

interface Props {
  searchParams: Promise<{ periode?: string }>;
}

function SumRow({ label, sum, sign = 1, strong = false }: { label: string; sum: ReportSum; sign?: 1 | -1; strong?: boolean }) {
  const v = (ore: number) => (ore === 0 ? "–" : kr(sign * ore));
  return (
    <tr className={cn("border-t", strong && "font-medium")}>
      <th scope="row" className="py-2.5 pr-3 text-left font-[inherit]">
        {label}
      </th>
      <td className="py-2.5 pl-3 text-right tabular-nums">{v(sum.goodsOre)}</td>
      <td className="py-2.5 pl-3 text-right tabular-nums">{v(sum.shippingOre)}</td>
      <td className="py-2.5 pl-3 text-right tabular-nums">{v(sum.salesOre)}</td>
      <td className="py-2.5 pl-3 text-right tabular-nums">{v(sum.netOre)}</td>
      <td className="py-2.5 pl-3 text-right tabular-nums">{v(sum.vatOre)}</td>
    </tr>
  );
}

export default async function VatReportPage({ searchParams }: Props) {
  await requireAdminPage();
  const w = await getWords();
  const { periode } = await searchParams;
  const period = parsePeriod(periode) ?? parsePeriod(currentTermKey())!;
  const report = await vatReport(period);
  const { sales, credits, total, giftCards } = report;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl md:text-4xl">MVA-rapport</h1>
          <p className="mt-1 text-sm text-foreground/70">Salg i nettbutikken · {period.label}</p>
        </div>
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <form className="flex min-w-0 max-w-full items-center gap-2">
            <label htmlFor="periode" className="sr-only">
              Periode
            </label>
            <select
              id="periode"
              name="periode"
              defaultValue={period.key}
              className="h-10 min-w-0 max-w-full flex-1 rounded-full border bg-card px-4 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {periodOptions().map((g) => (
                <optgroup key={g.group} label={g.group}>
                  {g.periods.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <Button type="submit" variant="outline" className="h-10 rounded-full">
              Vis
            </Button>
          </form>
          <Button asChild variant="blue" className="h-10 rounded-full">
            <a href={`/admin/rapport/mva.csv?periode=${encodeURIComponent(period.key)}`} download>
              <Download className="h-4 w-4" aria-hidden /> Last ned (CSV)
            </a>
          </Button>
        </div>
      </div>

      <StatGroup
        items={[
          { label: "Utgående mva.", value: kr(total.vatOre) },
          { label: "Grunnlag ekskl. mva.", value: kr(total.netOre) },
          {
            label: "Salg inkl. mva.",
            value: kr(total.salesOre),
            note: `${sales.count} ${sales.count === 1 ? "ordre" : "ordrer"}${credits.count > 0 ? `, ${credits.count} kreditert` : ""}`,
          },
        ]}
      />

      <section className="glass-kort rounded-[22px] mt-4 p-5 text-sm" aria-labelledby="mva-melding">
        <h2 id="mva-melding" className="font-medium">Til mva-meldingen</h2>
        <ul className="mt-2 space-y-1 text-foreground/75">
          {VAT_RATES.filter((rate) => rate === VAT_RATE || total.byRate[rate]?.netOre || total.byRate[rate]?.vatOre).map((rate) => (
            <li key={rate}>
              Kode {VAT_RETURN_CODES[rate]} – innenlands omsetning, {rate === VAT_RATE ? "alminnelig" : "middels"} sats {rate} %: grunnlag{" "}
              <strong className="tabular-nums">{kr(total.byRate[rate]?.netOre ?? 0)}</strong>, merverdiavgift{" "}
              <strong className="tabular-nums">{kr(total.byRate[rate]?.vatOre ?? 0)}</strong>.
            </li>
          ))}
        </ul>
      </section>

      <section className="glass-kort rounded-[22px] mt-4 overflow-x-auto p-5 text-sm" aria-labelledby="fordeling">
        <h2 id="fordeling" className="mb-2 font-medium">Fordeling</h2>
        <table className="w-full min-w-[36rem]">
          <thead className="text-xs text-foreground/60">
            <tr>
              <th scope="col" className="pb-2 text-left font-normal">
                <span className="sr-only">Type</span>
              </th>
              <th scope="col" className="pb-2 pl-3 text-right font-normal">Varer etter rabatt</th>
              <th scope="col" className="pb-2 pl-3 text-right font-normal">Frakt</th>
              <th scope="col" className="pb-2 pl-3 text-right font-normal">Inkl. mva.</th>
              <th scope="col" className="pb-2 pl-3 text-right font-normal">Ekskl. mva.</th>
              <th scope="col" className="pb-2 pl-3 text-right font-normal">Mva.</th>
            </tr>
          </thead>
          <tbody>
            <SumRow label={`Salg (${sales.count})`} sum={sales} />
            {credits.count > 0 && <SumRow label={`Kreditert (${credits.count})`} sum={credits} sign={-1} />}
            <SumRow label="Sum for perioden" sum={total} strong />
          </tbody>
        </table>
      </section>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <section className="glass-kort rounded-[22px] p-5 text-sm" aria-labelledby="betaling">
          <h2 id="betaling" className="mb-2 font-medium">Betalt med</h2>
          <dl className="space-y-1.5">
            <div className="flex justify-between">
              <dt className="text-foreground/70">Stripe (kort, Klarna, Apple/Google Pay)</dt>
              <dd className="tabular-nums">{kr(total.paidOre - total.vippsOre)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-foreground/70">Vipps</dt>
              <dd className="tabular-nums">{kr(total.vippsOre)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-foreground/70">Gavekort</dt>
              <dd className="tabular-nums">{kr(total.giftCardOre)}</dd>
            </div>
            <div className="flex justify-between border-t pt-1.5 font-medium">
              <dt>Sum</dt>
              <dd className="tabular-nums">{kr(total.paidOre + total.giftCardOre)}</dd>
            </div>
            <div className="flex justify-between pt-1.5">
              <dt className="text-foreground/70">Stripe-gebyr</dt>
              <dd className="tabular-nums">{fee(total.feeOre)}</dd>
            </div>
          </dl>
          <p className="mt-3 text-xs text-foreground/60">
            Stripe-gebyrene er hentet fra Stripe og føres som kostnad (uten mva.). Vipps-gebyrene står i Vipps-portalen (Rapporter).
          </p>
        </section>

        <section className="glass-kort rounded-[22px] p-5 text-sm" aria-labelledby="gavekort">
          <h2 id="gavekort" className="mb-2 font-medium">Gavekort</h2>
          <dl className="space-y-1.5">
            <div className="flex justify-between">
              <dt className="text-foreground/70">Solgt på nett ({giftCards.sold.length})</dt>
              <dd className="tabular-nums">{kr(giftCards.soldOre)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-foreground/70">Mva. på salget</dt>
              <dd className="tabular-nums">{kr(0)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-foreground/70">
                Stripe-gebyr
                {giftCards.feeMissing > 0 && <span className="text-foreground/55"> ({giftCards.feeMissing} ikke klart ennå)</span>}
              </dt>
              <dd className="tabular-nums">{fee(giftCards.feeOre)}</dd>
            </div>
            <div className="flex justify-between border-t pt-1.5 font-medium">
              <dt>Utbetalt etter gebyr</dt>
              <dd className="tabular-nums">{kr(giftCards.soldOre - giftCards.feeOre)}</dd>
            </div>
            <div className="flex justify-between pt-1.5">
              <dt className="text-foreground/70">Brukt i nettbutikken</dt>
              <dd className="tabular-nums">{kr(giftCards.usedInShopOre)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-foreground/70">Brukt {w.atPlace} (registrert i admin)</dt>
              <dd className="tabular-nums">{kr(giftCards.usedInClinicOre)}</dd>
            </div>
          </dl>
          <p className="mt-3 text-xs text-foreground/60">
            Et gavekort er en forskuddsbetaling som kan brukes på både behandlinger og produkter. Salget er derfor uten mva. og føres
            som gjeld. Mva. beregnes når gavekortet brukes: i nettbutikken er den med i ordrene over, {w.atPlace} i kassesystemet.
          </p>
        </section>
      </div>

      {giftCards.sold.length > 0 && (
        <section className="glass-kort rounded-[22px] mt-4 overflow-x-auto" aria-labelledby="gavekort-solgt">
          <h2 id="gavekort-solgt" className="border-b px-5 py-3 font-medium">Gavekort solgt på nett</h2>
          <table className="w-full min-w-[36rem] text-sm">
            <thead className="text-xs text-foreground/60">
              <tr>
                <th scope="col" className="px-5 py-2 text-left font-normal">Kode</th>
                <th scope="col" className="py-2 text-left font-normal">Dato</th>
                <th scope="col" className="py-2 pl-3 text-right font-normal">Beløp</th>
                <th scope="col" className="py-2 pl-3 text-right font-normal">Mva.</th>
                <th scope="col" className="py-2 pl-3 text-right font-normal">Stripe-gebyr</th>
                <th scope="col" className="px-5 py-2 text-right font-normal">Utbetalt</th>
              </tr>
            </thead>
            <tbody>
              {giftCards.sold.map((c) => (
                <tr key={c.code} className="border-t">
                  <td className="px-5 py-2.5 font-mono text-xs tracking-wider">{c.code}</td>
                  <td className="py-2.5 tabular-nums">{dateFormat.format(c.date)}</td>
                  <td className="py-2.5 pl-3 text-right tabular-nums">{kr(c.amountOre)}</td>
                  <td className="py-2.5 pl-3 text-right tabular-nums">{kr(0)}</td>
                  <td className="py-2.5 pl-3 text-right tabular-nums">{fee(c.feeOre)}</td>
                  <td className="px-5 py-2.5 text-right tabular-nums">{c.feeOre == null ? "–" : kr(c.amountOre - c.feeOre)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="glass-kort rounded-[22px] mt-4 overflow-x-auto" aria-labelledby="ordrer">
        <h2 id="ordrer" className="border-b px-5 py-3 font-medium">Ordrer</h2>
        {report.rows.length === 0 ? (
          <p className="px-5 py-6 text-sm text-foreground/60">Ingen salg i perioden.</p>
        ) : (
          <table className="w-full min-w-[44rem] text-sm">
            <thead className="text-xs text-foreground/60">
              <tr>
                <th scope="col" className="px-5 py-2 text-left font-normal">Ordre</th>
                <th scope="col" className="py-2 text-left font-normal">Dato</th>
                <th scope="col" className="py-2 pl-3 text-left font-normal">Kunde</th>
                <th scope="col" className="py-2 pl-3 text-right font-normal">Inkl. mva.</th>
                <th scope="col" className="py-2 pl-3 text-right font-normal">Mva.</th>
                <th scope="col" className="py-2 pl-3 text-right font-normal">Gavekort</th>
                <th scope="col" className="py-2 pl-3 text-right font-normal">Kort / Vipps</th>
                <th scope="col" className="px-5 py-2 text-right font-normal">Gebyr</th>
              </tr>
            </thead>
            <tbody>
              {report.rows.map((r) => {
                const sign = r.kind === "credit" ? -1 : 1;
                return (
                  <tr key={`${r.source ?? "ordre"}-${r.kind}-${r.orderId}`} className="border-t">
                    <td className="px-5 py-2.5">
                      {r.source === "kurs" ? (
                        <span className="font-medium">Kurs</span>
                      ) : (
                        <Link href={`/admin/ordrer/${r.orderId}`} className="font-medium underline-offset-2 hover:underline">
                          #{r.orderId}
                        </Link>
                      )}
                      {r.kind === "credit" && <span className="ml-2 text-xs text-danger">kreditert</span>}
                    </td>
                    <td className="py-2.5 tabular-nums">{dateFormat.format(r.date)}</td>
                    <td className="max-w-[12rem] truncate py-2.5 pl-3">{r.name || r.email}</td>
                    <td className="py-2.5 pl-3 text-right tabular-nums">{kr(sign * r.salesOre)}</td>
                    <td className="py-2.5 pl-3 text-right tabular-nums">{kr(sign * r.vatOre)}</td>
                    <td className="py-2.5 pl-3 text-right tabular-nums">{r.giftCardOre ? kr(sign * r.giftCardOre) : "–"}</td>
                    <td className="py-2.5 pl-3 text-right tabular-nums">
                      {kr(sign * r.paidOre)}
                      {r.provider === "vipps" && <span className="ml-1 text-xs text-foreground/55">Vipps</span>}
                    </td>
                    <td className="px-5 py-2.5 text-right tabular-nums text-foreground/70">
                      {r.kind === "credit" ? "–" : r.provider === "vipps" ? "Vipps" : fee(r.feeOre)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <p className="mt-4 flex gap-2 text-xs text-foreground/60">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        <span>
          Gjelder nettbutikken. Salg {w.atPlace} føres i kassesystemet som før. Et kjøp regnes med når det er betalt; en kansellert ordre
          trekkes fra i perioden den ble kansellert. Rabattkoder reduserer grunnlaget, gavekort er betaling og gjør det ikke.
        </span>
      </p>
    </div>
  );
}
