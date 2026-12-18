import { CheckCircle2, CreditCard, ExternalLink } from "lucide-react";
import { PageHeader } from "@/components/admin/page-kit";
import { Button } from "@/components/ui/button";
import { isTuliAdmin, requireAdminPage } from "@/lib/auth/admin";
import { getPlatformStripe } from "@/lib/stripe/config";
import { stripeConnectClientId } from "@/lib/stripe/oauth";
import { getSite, getTenant, getTenantId, tenantSecret } from "@/lib/tenant/context";
import type { TenantModules } from "@/lib/tenant/types";
import { updateTenantSettings } from "@/lib/tenant/registry";
import { disconnectStripeOAuth, startStripeOAuth, startStripeOnboarding } from "./actions";
import { PAID_ONLINE } from "@/plugins/registry";

export const metadata = { title: "Betaling" };
export const dynamic = "force-dynamic";

/** What happened, back from Stripe (/api/stripe/oauth, or Stripe's onboarding) */
const RESULT: Record<string, { ok: boolean; text: string }> = {
  koblet: { ok: true, text: "Stripe-kontoen er koblet til Tuli. Kortbetalingene går nå gjennom Tuli, til den samme kontoen som før." },
  "ikke-klar": { ok: false, text: "Kontoen er koblet, men Stripe sier at den ikke kan ta imot betaling ennå. Fullfør opplysningene hos Stripe, og prøv igjen." },
  avbrutt: { ok: false, text: "Tilkoblingen ble avbrutt hos Stripe. Ingenting er endret." },
  "i-bruk": { ok: false, text: "Denne Stripe-kontoen er allerede koblet til en annen bedrift hos Tuli. Ingenting er endret. Kontakt Tuli hvis den skal flyttes." },
  feil: { ok: false, text: "Tilkoblingen virket ikke. Ingenting er endret. Prøv igjen, eller kontakt Tuli." },
  frakoblet: { ok: true, text: "Koblet fra Tuli. Kortbetalingene går gjennom bedriftens egen Stripe-nøkkel igjen." },
};

/** What the customers pay by card for, in the order of the menu (only what the business has on) */
const PAID = PAID_ONLINE;

/** «Kortbetaling med Stripe gjennom Tuli, for …»: what the methods are depends on the Stripe account (simulering 2026-11-29) */
function summary(modules: TenantModules): string {
  const parts = PAID.filter(([m]) => modules[m]).map(([, label]) => label);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} og ${parts.at(-1)}` : parts[0];
  return `Kortbetaling med Stripe gjennom Tuli${list ? `, for ${list}` : ""}. Hvilke betalingsmåter kundene ser, kommer an på Stripe-kontoen.`;
}

/**
 * Admin → Betaling: setting up card payments, which go through Tuli with Stripe (Ryan 2026-11-27).
 * - A business with its own Stripe account from before (set up by Tuli) connects it to Tuli: the
 *   owner logs in to it at Stripe (OAuth, src/lib/stripe/oauth.ts) and keeps its history and payouts.
 * - A business without one sets up a Stripe account through Tuli (Stripe's onboarding, Express).
 * - Connected: what it is, and where the money goes.
 */
export default async function PaymentPage({ searchParams }: { searchParams: Promise<{ stripe?: string }> }) {
  const tuli = isTuliAdmin(await requireAdminPage());
  const [{ stripe: back }, site, id, ownKey, tenant] = await Promise.all([searchParams, getSite(), getTenantId(), tenantSecret("STRIPE_SECRET_KEY"), getTenant()]);
  const platform = getPlatformStripe();
  let connect = site.stripeConnect;

  // Back from Stripe's onboarding: switch the connected account on once Stripe says it can take payments
  if (platform && connect && !connect.active && back === "ferdig") {
    const account = await platform.accounts.retrieve(connect.accountId);
    if (account.charges_enabled && account.details_submitted) {
      connect = { ...connect, active: true };
      await updateTenantSettings(id, { stripeConnect: connect });
    }
  }

  const result = back ? RESULT[back] : undefined;
  const ready = Boolean(platform);
  const oauth = ready && Boolean(stripeConnectClientId());

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader back={{ href: "/admin/innstillinger", label: "Innstillinger" }} title="Betaling" summary={summary(tenant.modules)} />

      {result && <p className={result.ok ? "mb-4 rounded-xl border border-ok-line bg-ok-soft px-4 py-3 text-sm text-ok" : "mb-4 rounded-xl border border-danger-line bg-danger-soft px-4 py-3 text-sm text-danger"}>{result.text}</p>}

      <section className="glass-kort rounded-[22px] p-5">
        <h2 className="flex items-center gap-2 font-medium">
          <CreditCard className="h-4 w-4" aria-hidden /> Stripe gjennom Tuli
        </h2>

        {connect?.active ? (
          // Set up
          <>
            <p className="mt-3 flex items-center gap-2 text-sm font-medium text-ok">
              <CheckCircle2 className="h-4 w-4" aria-hidden /> Betaling er satt opp
            </p>
            <p className="mt-1 text-sm text-foreground/75">
              {connect.via === "oauth"
                ? "Kortbetalingene går gjennom Tuli til bedriftens egen Stripe-konto. Historikken, utbetalingene og betalingsmåtene er som før."
                : "Kortbetalingene går gjennom Tuli til bedriftens Stripe-konto, og pengene utbetales til kontonummeret dere la inn hos Stripe."}
            </p>
            <a href="https://dashboard.stripe.com" target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1 text-sm font-medium underline underline-offset-2">
              Åpne Stripe <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </a>
            {connect.via === "oauth" && tuli && (
              <form action={disconnectStripeOAuth} className="mt-4 border-t pt-4">
                <Button type="submit" variant="outline" size="sm">Koble fra Tuli</Button>
                <span className="ml-3 text-xs text-foreground/60">Bare for Tuli: betalingene går da gjennom bedriftens egen nøkkel igjen.</span>
              </form>
            )}
          </>
        ) : ownKey ? (
          // Its own Stripe account from before: connect it to Tuli
          <>
            <p className="mt-3 text-sm text-foreground/75">
              Kortbetalingene virker i dag med bedriftens egen Stripe-konto, men er ikke koblet til Tuli ennå. Koble kontoen til Tuli, så setter
              Tuli opp og følger med på betalingene for dere.
            </p>
            {oauth ? (
              <form action={startStripeOAuth} className="mt-4">
                <Button type="submit" variant="blue">Koble Stripe-kontoen til Tuli</Button>
                <ol className="mt-3 list-decimal space-y-1 pl-5 text-xs text-foreground/65">
                  <li>Logg inn hos Stripe med bedriftens egen Stripe-konto.</li>
                  <li>Velg kontoen, og godkjenn Tuli.</li>
                  <li>Du kommer tilbake hit. Kontoen, historikken og utbetalingene er som før, og betalinger fra før kan fortsatt refunderes.</li>
                </ol>
              </form>
            ) : (
              <p className="mt-3 text-sm text-foreground/60">Tilkoblingen er ikke klar hos Tuli ennå.</p>
            )}
          </>
        ) : (
          // No Stripe account: set one up through Tuli
          <>
            <p className="mt-3 text-sm text-foreground/75">
              {connect ? "Oppsettet hos Stripe er ikke ferdig. Fortsett der du slapp." : "Kortbetaling er ikke satt opp ennå."}
              {back === "ferdig" && connect && " Stripe sjekker fortsatt opplysningene; prøv igjen om litt."}
            </p>
            {ready ? (
              <form action={startStripeOnboarding} className="mt-4">
                <Button type="submit" variant="blue">{connect ? "Fortsett hos Stripe" : "Sett opp betaling med Stripe"}</Button>
                <p className="mt-2 text-xs text-foreground/60">Du fyller inn bedriften, eieren og kontonummeret hos Stripe. Pengene går rett til bedriftens konto.</p>
              </form>
            ) : (
              <p className="mt-3 text-sm text-foreground/60">Betaling gjennom Tuli er ikke klar ennå.</p>
            )}
          </>
        )}
      </section>
    </div>
  );
}
