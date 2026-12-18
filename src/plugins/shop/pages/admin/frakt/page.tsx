import Link from "@/components/admin/Link";
import { PageHeader } from "@/components/admin/page-kit";
import { ArrowLeft, CheckCircle2, CircleDashed, Store } from "lucide-react";
import { isTuliAdmin, requireAdminPage } from "@/lib/auth/admin";
import { redirect } from "next/navigation";
import { getTenant } from "@/lib/tenant/context";
import { setPickupChoice } from "./actions";
import ShippingPriceForm from "./ShippingPriceForm";
import { PLATFORM } from "@/closed/platform";
import { wordsFor } from "@/lib/tenant/words";
import {
  getAgreements,
  getManagerships,
  hasProfraktKey,
  isProfraktStage,
  pickSender,
  productRule,
  shippingProduct,
  ShippingError,
  type Agreement,
  type Managership,
} from "../../../api/shipping";

export const metadata = { title: "Fraktoppsett" };

function Step({ done, children }: { done: boolean; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      {done ? (
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-ok" aria-label="Ferdig" />
      ) : (
        <CircleDashed className="mt-0.5 h-5 w-5 shrink-0 text-foreground/40" aria-label="Ikke gjort" />
      )}
      <span>{children}</span>
    </li>
  );
}

export default async function ShippingSetupPage() {
  // The price is the business's own when it signed up itself (simulering 2026-11-28); the labels through
  // Profrakt, and the whole page for businesses set up by Tuli, are Tuli's (Ryan 2026-11-27)
  const tuli = isTuliAdmin(await requireAdminPage());
  const tenant = await getTenant();
  if (!tuli && tenant.createdVia !== "registrering") redirect("/admin/ordrer");
  const ship = tenant.settings.shipping;
  const w = wordsFor(tenant.settings);
  const priceForm = (
    <section className="glass-kort rounded-[22px] mb-6 p-5" aria-labelledby="fraktpris">
      <h2 id="fraktpris" className="mb-4 font-serif text-2xl">Fraktpris</h2>
      <ShippingPriceForm cost={ship.cost} freeThreshold={ship.freeThreshold} pickup={Boolean(ship.pickupInCart)} pickupLabel={ship.pickupLabel || `Hent ${w.atPlace}`} />
    </section>
  );
  if (!tuli)
    return (
      <div className="mx-auto max-w-3xl">
        <Link href="/admin/butikk" className="mb-4 inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Salg
        </Link>
        <PageHeader title="Frakt" summary="Hva kundene betaler for frakt, og om de kan hente selv." />
        {priceForm}
        <section className="glass-kort rounded-[22px] p-5 text-sm">
          <h2 className="font-medium">Sende pakkene</h2>
          <p className="mt-1 text-foreground/70">
            Dere sender med transportøren dere vil. Når pakken er sendt, åpner dere ordren og trykker «Merk som sendt» med sporingsnummeret, så får kunden e-post.
            Vil dere skrive ut fraktetiketter rett fra admin, kobler Tuli dere til Profrakt. Ta kontakt på {PLATFORM.contactEmail}.
          </p>
        </section>
      </div>
    );
  const [hasKey, choice, stage] = await Promise.all([hasProfraktKey(), shippingProduct(), isProfraktStage()]);
  const pickupChoice = tenant.settings.shipping.pickupChoice !== false;
  const failure = (e: unknown) => (e instanceof ShippingError ? e.message : "Fikk ikke kontakt med Profrakt.");

  // Agreements belong to a sender address, so the addresses come first
  let managerships: Managership[] = [];
  let agreements: Agreement[] = [];
  let error: string | null = null;
  let agreementError: string | null = null;
  if (hasKey) {
    try {
      managerships = await getManagerships();
    } catch (e) {
      error = failure(e);
    }
  }
  const senderId = error ? null : await pickSender(managerships);
  if (senderId) {
    try {
      agreements = await getAgreements(senderId);
    } catch (e) {
      agreementError = failure(e);
    }
  }
  const sender = managerships.find((m) => m.id === senderId);
  const chosenAgreement = agreements.find((a) => a.id === choice?.agreement);
  const chosenProduct = chosenAgreement?.products.find((p) => p.identifier === choice?.product);

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/admin/ordrer" className="mb-4 inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Ordrer
      </Link>
      <PageHeader title="Fraktoppsett" summary={<>Fraktetiketter lages i Profrakt. Sporingsnummer og etikett legges på ordren automatisk. Profrakt fakturerer først når transportøren har tatt imot pakken.</>} />
      {tenant.createdVia === "registrering" && priceForm}

      <section className="glass-kort rounded-[22px] p-5 text-sm">
        <ol className="space-y-3">
          <Step done={hasKey && !error}>
            Profrakt koblet til{stage && " (testmiljø)"}
            {error && <span className="block text-danger">{error}</span>}
            {!hasKey && <span className="block text-foreground/65">Legg inn PROFRAKT_API_KEY i Vercel.</span>}
          </Step>
          <Step done={Boolean(sender)}>
            Avsenderadresse{sender ? `: ${sender.alias || sender.name}, ${sender.address1}, ${sender.postalCode} ${sender.city}` : ""}
            {!sender && hasKey && !error && (
              <span className="block text-foreground/65">
                {managerships.length === 0
                  ? "Kontoen har ingen avsenderadresse ennå. Legg den inn hos Profrakt."
                  : "Velg en adresse under og legg ID-en inn som PROFRAKT_SENDER_ID."}
              </span>
            )}
          </Step>
          <Step done={Boolean(chosenProduct)}>
            Fraktprodukt{chosenProduct ? `: ${chosenAgreement!.carrier.name} – ${chosenProduct.name}` : ""}
            {agreementError && <span className="block text-danger">{agreementError}</span>}
            {!chosenProduct && sender && !agreementError && (
              <span className="block text-foreground/65">
                {choice
                  ? `Fant ikke «${choice.product}» på avtale ${choice.agreement}. Velg fra listen under.`
                  : "Velg et produkt under og legg inn PROFRAKT_AGREEMENT_ID og PROFRAKT_PRODUCT i Vercel."}
              </span>
            )}
          </Step>
        </ol>
      </section>

      {/* Ryan 2026-11-27: Bring adds a charge when the customer has chosen the pickup point */}
      <section className="glass-kort rounded-[22px] mt-6 p-5 text-sm" aria-labelledby="hentested">
        <h2 id="hentested" className="font-medium">Hentested i handlekurven</h2>
        <form action={setPickupChoice} className="mt-3 space-y-3">
          <label className="flex cursor-pointer items-start gap-2.5">
            <input type="checkbox" name="hentested" value="på" defaultChecked={pickupChoice} className="mt-0.5 h-4 w-4 accent-[var(--primary)]" />
            <span>
              La kunden velge hentested
              <span className="block text-foreground/65">
                Når kunden har valgt hentested selv, legger Bring på et tillegg på etiketten. Uten valget leverer fraktselskapet i postkassen eller til nærmeste hentested.
              </span>
            </span>
          </label>
          <button type="submit" className="h-9 rounded-full bg-primary px-4 font-medium text-primary-foreground hover:bg-primary/90">
            Lagre
          </button>
        </form>
      </section>

      {managerships.length > 0 && (
        <section className="glass-kort rounded-[22px] mt-6 overflow-hidden" aria-labelledby="avsender">
          <h2 id="avsender" className="border-b px-4 py-3 font-medium">Avsenderadresser</h2>
          <ul className="divide-y text-sm">
            {managerships.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                <span>
                  {m.alias || m.name}
                  <span className="text-foreground/60"> · {[m.address1, `${m.postalCode ?? ""} ${m.city ?? ""}`.trim()].filter(Boolean).join(", ")}</span>
                </span>
                <code className={m.id === senderId ? "rounded bg-ok-soft px-2 py-0.5 text-ok" : "text-foreground/70"}>{m.id}</code>
              </li>
            ))}
          </ul>
        </section>
      )}

      {agreements.map((a) => (
        <section key={a.id} className="glass-kort rounded-[22px] mt-6 overflow-hidden" aria-label={a.carrier.name}>
          <h2 className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 font-medium">
            <span>
              {a.carrier.name}
              {a.description && <span className="font-normal text-foreground/60"> · {a.description}</span>}
            </span>
            <code className="text-sm font-normal text-foreground/70">avtale {a.id}</code>
          </h2>
          <ul className="divide-y text-sm">
            {a.products
              .filter((p) => !p.isB2B)
              .map((p) => {
                const chosen = a.id === choice?.agreement && p.identifier === choice?.product;
                return (
                  <li key={p.identifier} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                    <span className="flex items-center gap-2">
                      {p.name}
                      {productRule(p, "requires_service_partner") && (
                        <span className="inline-flex items-center gap-1 text-foreground/60">
                          <Store className="h-3.5 w-3.5" aria-hidden /> hentested
                        </span>
                      )}
                    </span>
                    <code className={chosen ? "rounded bg-ok-soft px-2 py-0.5 text-ok" : "text-foreground/70"}>{p.identifier}</code>
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
    </div>
  );
}
