import Link from "@/components/admin/Link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { requireAdminPage } from "@/lib/auth/admin";
import { getGiftCard, isUsable } from "../../lib/gift-cards";
import GiftCardVisual from "../../components/GiftCardVisual";
import GiftCardStatusBadge from "../../components/GiftCardStatusBadge";
import { formatPrice } from "@/lib/utils";
import UseGiftCardForm from "./UseGiftCardForm";
import CancelGiftCardButton from "./CancelGiftCardButton";
import { getTenant } from "@/lib/tenant/context";
import { getWords } from "@/lib/tenant/get-words";


const dateFormat = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Oslo",
});
const dayFormat = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Oslo" });

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ny?: string }>;
}

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  return { title: `Gavekort ${id}` };
}

export default async function AdminGiftCardPage({ params, searchParams }: Props) {
  await requireAdminPage();
  const w = await getWords();
  const { id } = await params;
  const { ny } = await searchParams;
  const card = Number.isInteger(Number(id)) ? await getGiftCard(Number(id)) : null;
  if (!card) notFound();
  const usable = isUsable(card);

  return (
    <div className="mx-auto max-w-5xl">
      <Link href="/admin/gavekort" className="mb-4 inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Alle gavekort
      </Link>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="font-mono text-2xl tracking-wider md:text-3xl">{card.code}</h1>
        <GiftCardStatusBadge card={card} className="text-sm" />
      </div>

      {ny && (
        <p role="status" className="mb-6 rounded-2xl border border-ok-line bg-ok-soft px-4 py-3 text-sm text-ok">
          Gavekortet er laget. Åpne gavekortsiden for å skrive det ut eller sende lenken til kunden.
        </p>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-4">
          <section className="glass-kort rounded-[22px] p-5" aria-labelledby="saldo">
            <p id="saldo" className="text-sm text-foreground/70">Saldo</p>
            <p className="stat-number text-4xl">{formatPrice(card.balanceOre / 100)}</p>
            <p className="mt-1 text-sm text-foreground/70">
              av {formatPrice(card.amountOre / 100)}
              {card.expiresAt && ` · gyldig til ${dayFormat.format(card.expiresAt)}`}
            </p>
            {usable && <UseGiftCardForm id={card.id} balanceOre={card.balanceOre} atPlace={w.atPlace} />}
          </section>

          <section className="glass-kort rounded-[22px] p-5" aria-labelledby="historikk">
            <h2 id="historikk" className="mb-3 font-medium">Historikk</h2>
            <ul className="divide-y text-sm">
              {card.uses.map((u) => (
                <li key={u.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2.5">
                  <span>
                    {u.amountOre < 0 ? "Tilbakeført" : u.place === "klinikk" ? `Brukt ${w.atPlace}` : "Brukt i nettbutikken"}
                    {u.orderId && (
                      <>
                        {" "}
                        (<Link href={`/admin/ordrer/${u.orderId}`} className="underline underline-offset-2">ordre {u.orderId}</Link>)
                      </>
                    )}
                    {u.note && <span className="text-foreground/65"> · {u.note}</span>}
                    <span className="block text-xs text-foreground/60">
                      {dateFormat.format(u.createdAt)}
                      {u.createdBy && ` · ${u.createdBy}`}
                    </span>
                  </span>
                  <span className="tabular-nums">
                    {u.amountOre < 0 ? "+" : "−"}
                    {formatPrice(Math.abs(u.amountOre) / 100)}
                  </span>
                </li>
              ))}
              <li className="flex flex-wrap items-baseline justify-between gap-2 py-2.5">
                <span>
                  {card.source === "klinikk"
                    ? `Laget i admin (solgt ${w.atPlace})`
                    : card.source === "shopify"
                      ? "Kjøpt i Shopify-butikken (overført med ny kode)"
                      : card.source === "bonus"
                        ? "Bonus fra gavekortkampanjen (ikke betalt)"
                        : "Kjøpt på nett"}
                  <span className="block text-xs text-foreground/60">{dateFormat.format(card.paidAt ?? card.createdAt)}</span>
                </span>
                <span className="tabular-nums">+{formatPrice(card.amountOre / 100)}</span>
              </li>
            </ul>
          </section>
        </div>

        <aside className="space-y-4">
          <GiftCardVisual
            brand={(await getTenant()).name}
            amountOre={card.amountOre}
            code={card.code}
            recipientName={card.recipientName}
            message={card.message}
            expiresAt={card.expiresAt}
          />
          {card.paidAt && card.status !== "cancelled" && (
            <a
              href={`/gavekort/kort/${card.publicId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-1.5 text-sm text-primary hover:underline"
            >
              Åpne gavekortsiden (skriv ut / send) <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </a>
          )}
          <section className="glass-kort rounded-[22px] p-5 text-sm">
            <h2 className="mb-2 font-medium">Kjøper</h2>
            <p>{card.buyerName || "—"}</p>
            {card.buyerEmail && (
              <a href={`mailto:${card.buyerEmail}`} className="break-all text-primary hover:underline">
                {card.buyerEmail}
              </a>
            )}
            {card.note && <p className="mt-3 text-foreground/70">{card.note}</p>}
            {card.stripePaymentIntentId && (
              <a
                href={`https://dashboard.stripe.com/payments/${card.stripePaymentIntentId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex items-center gap-1.5 text-primary hover:underline"
              >
                Se betalingen i Stripe <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              </a>
            )}
          </section>
          {card.status === "active" && <CancelGiftCardButton id={card.id} />}
        </aside>
      </div>
    </div>
  );
}
