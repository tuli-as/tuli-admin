import Link from "@/components/admin/Link";
import { ArrowRight, Blocks, Building2, CreditCard, Globe, KeyRound, Truck, Wallet } from "lucide-react";
import { hasSelfServeAdmin, siteEditor } from "@/lib/tenant/admin-mode";
import { PageHeader } from "@/components/admin/page-kit";
import { isTuliAdmin, requireAdminPage } from "@/lib/auth/admin";
import { getTenant, tenantSecret } from "@/lib/tenant/context";
import { SUBSCRIPTION } from "@/closed/subscription";
import { hasOrCanAsk, ON_REQUEST_MODULES } from "@/lib/tenant/industry";
import { PAYMENT_PLUGINS, PLUGIN_LABELS } from "@/plugins/registry";

export const metadata = { title: "Innstillinger" };
export const dynamic = "force-dynamic";

/** One colour per card, as on Oversikt */
const TONES = [
  ["#DCEBDD", "#1F5A3F"],
  ["#DCEBFA", "#1B4F8A"],
  ["#EDE6F7", "#5B2E9E"],
  ["#FCEBD9", "#8A4B12"],
  ["#DFF1EE", "#0E5E54"],
  ["#FFF0C2", "#6B4A00"],
  ["#F6D5E3", "#8A1F4E"],
] as const;

/** Functions that take payment, so card payment has to be set up for them (`takesPayment` in the plugins) */
const TAKES_PAYMENT = PAYMENT_PLUGINS;

/**
 * Admin → Innstillinger (Ryan 2026-11-22): the settings in one place, as cards, under Statistikk in the
 * menu. Betaling only when a function takes payment, Frakt with the online shop, and the subscription for a
 * business that signed up itself. Each card says how it stands, so the page is also a check.
 */
export default async function SettingsPage() {
  const tuli = isTuliAdmin(await requireAdminPage());
  const tenant = await getTenant();
  const m = tenant.modules;
  const selfServe = tenant.createdVia === "registrering";
  const ownKey = await tenantSecret("STRIPE_SECRET_KEY");

  const s = tenant.settings;
  // What the business can ask Tuli for and does not have, by name
  const askFor: readonly (keyof typeof PLUGIN_LABELS)[] = ON_REQUEST_MODULES;
  const toAskFor = askFor.filter((id) => !m[id] && hasOrCanAsk(id, tenant)).map((id) => PLUGIN_LABELS[id].toLowerCase());
  const cards = [
    // The business's own details, used across the site, e-mails and receipts (Ryan 2026-11-29)
    {
      href: "/admin/bedriften",
      icon: Building2,
      title: "Bedriften min",
      text: "Navn, organisasjonsnummer, kontakt, åpningstider, logo og ikon.",
      status: s.phone && s.address ? { ok: true, label: "Fylt ut" } : { ok: false, label: "Mangler kontaktinformasjon" },
    },
    TAKES_PAYMENT.some((k) => m[k]) && {
      href: "/admin/betaling",
      icon: CreditCard,
      title: "Betaling",
      text: "Hvordan kundene betaler med kort.",
      // Set up = through Tuli (Ryan 2026-11-27); its own key alone is not
      status: tenant.settings.stripeConnect?.active ? { ok: true, label: "Satt opp" } : ownKey ? { ok: false, label: "Koble til Tuli" } : { ok: false, label: "Ikke satt opp ennå" },
    },
    // Set up by Tuli, so only Tuli's own people see it (Ryan 2026-11-27)
    tuli && m.shop && !selfServe && { href: "/admin/frakt", icon: Truck, title: "Frakt", text: "Avtalen med transportøren, og fraktetiketter." },
    // A business that signed up itself sets its own shipping price under Salg → Frakt (Ryan 2026-11-28)
    { href: "/admin/tilganger", icon: KeyRound, title: "Tilganger", text: "Hvem som kan logge inn i admin, og invitere flere." },
    // The website's pages and the functions, each on or off (Ryan 2026-11-29)
    siteEditor(tenant) === "standard" && { href: "/admin/nettside/innstillinger", icon: Globe, title: "Nettsiden", text: "Sidene og funksjonene på nettsiden, menyen og footeren." },
    // What can be asked for, only where the business can have it (simulering 2026-11-29)
    hasSelfServeAdmin(tenant) && { href: "/admin/funksjoner/alle", icon: Blocks, title: "Funksjoner", text: toAskFor.length ? `Slå funksjoner av og på, og be om ${toAskFor.join(" og ")}.` : "Slå funksjoner av og på." },
    SUBSCRIPTION !== null &&
      selfServe && {
        href: SUBSCRIPTION.card.href,
        icon: Wallet,
        title: SUBSCRIPTION.card.title,
        text: SUBSCRIPTION.card.text,
        status: SUBSCRIPTION.card.status(tenant),
      },
  ].filter((c): c is Exclude<typeof c, false | undefined> => Boolean(c));

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Innstillinger" summary={SUBSCRIPTION ? "Bedriften, betaling, tilganger, nettsiden og abonnementet." : "Bedriften, betaling, tilganger og nettsiden."} />
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map(({ href, icon: Icon, title, text, status }, i) => (
          <li key={href}>
            <Link
              href={href}
              className="hjem-kort glass-kort rounded-[22px] group flex h-full flex-col p-5 transition-colors hover:border-primary/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span className="flex items-start justify-between gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-xl shadow-[inset_0_1px_0_rgb(255_255_255/0.6)]" style={{ backgroundColor: TONES[i % TONES.length][0], color: TONES[i % TONES.length][1] }} aria-hidden>
                  <Icon className="h-5 w-5" />
                </span>
                <ArrowRight className="mt-1 h-4 w-4 text-foreground/40 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" aria-hidden />
              </span>
              <span className="mt-4 font-semibold">{title}</span>
              <span className="mt-1 text-sm text-foreground/70">{text}</span>
              {status && (
                <span className={`mt-3 inline-flex items-center gap-1.5 text-xs font-medium ${status.ok ? "text-ok" : "text-warn"}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${status.ok ? "bg-ok" : "bg-warn"}`} aria-hidden />
                  {status.label}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
