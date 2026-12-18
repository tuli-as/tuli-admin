import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarCheck, GraduationCap, LayoutDashboard, LogOut, Package, ShoppingBag } from "lucide-react";
import { requireCustomer } from "@/lib/auth/customer";
import { isAdminEmail } from "@/lib/auth/admin";
import { siteConstants } from "@/lib/tenant/site-constants";
import { getTenant } from "@/lib/tenant/context";
import { getMembership } from "@/plugins/club/api/club";
import MemberCard from "@/components/club/MemberCard";
import { Button } from "@/components/ui/button";
import { customerSignOut, joinClubAction } from "./actions";
import LeaveClubButton from "./LeaveClubButton";
import VerifyEmailButton from "./VerifyEmailButton";
import SmsSettings from "./SmsSettings";
import BonusSection from "./BonusSection";
import { hasGoogleAccount } from "@/lib/auth/accounts";
import { freeShippingSentence } from "@/lib/tenant/site-text";
import { getSite } from "@/lib/tenant/context";
import { copyText } from "@/lib/tenant/copy";
import { getWords } from "@/lib/tenant/get-words";
import { getBonusSettings } from "@/plugins/club/api/bonus";
import { clubPromise } from "@/components/club/club-text";
import { visitorPage } from "@/lib/tenant/visitors";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Min konto",
  robots: { index: false, follow: false },
};

interface Props {
  searchParams: Promise<{ bekreftet?: string }>;
}

async function AccountPage({ searchParams }: Props) {
  const w = await getWords();
  const [{ BOOKING_URL, CLUB_NAME, CLUB_WELCOME_CODE, FREE_SHIPPING_THRESHOLD }, site] = await Promise.all([siteConstants(), getSite()]);
  const customer = await requireCustomer("/konto");
  const [{ modules }, googleLinked, { bekreftet }] = await Promise.all([getTenant(), hasGoogleAccount(customer.id), searchParams]);
  // The membership card and bonus only when the business has the customer club
  const membership = modules.club ? await getMembership(customer) : null;
  const memberSince = customer.createdAt.toLocaleDateString("nb-NO", { month: "long", year: "numeric" });
  // The club's words from what is switched on, for a business that chose its trade at sign-up (simulering
  // 2026-11-29, V12); one set up by Tuli (no industry) keeps its own
  const chosen = Boolean(site.industry);
  const clubOn = chosen && modules.club ? { bonus: Boolean(modules.shop) && (await getBonusSettings()).enabled, newsletter: Boolean(modules.newsletter) } : null;

  const links = [
    ...(modules.shop
      ? [
          { href: "/konto/ordrer", label: "Mine ordrer", text: "Se ordrene dine og status på leveringen.", icon: Package },
          { href: "/produkter", label: "Nettbutikken", text: `${copyText(site, "konto.shopText")}${freeShippingSentence(FREE_SHIPPING_THRESHOLD)}`, icon: ShoppingBag },
        ]
      : []),
    ...(modules.treatments && BOOKING_URL && modules.booking
      ? [{ href: "/konto/timer", label: "Mine timer", text: "Se, flytt eller avbestill timene dine.", icon: CalendarCheck }]
      : []),
    // With courses, also without booking (simulering 2026-11-29, F8: a yoga studio's participants found no way back)
    ...(modules.courses ? [{ href: "/konto/kurs", label: "Mine kurs", text: "Se påmeldingene dine, og meld deg av.", icon: GraduationCap }] : []),
    ...(modules.treatments && BOOKING_URL
      ? [{ href: BOOKING_URL, label: "Bestill time", text: copyText(site, "konto.bookingText"), icon: CalendarCheck, external: BOOKING_URL.startsWith("http") }]
      : []),
  ];
  // What the admin has, for its link: the shop's words where there is a shop (as before), otherwise what is
  // switched on (simulering 2026-11-29, V10: a chiropractor was told «Produkter, lager, ordrer og kunder»)
  const adminParts = [
    modules.booking && "timebestilling",
    modules.treatments && w.services,
    modules.courses && "kurs",
    modules.giftCards && "gavekort",
    "kunder",
    // A module that is not set at all is undefined, not false (simulering 2026-12-01: «tjenester, , gavekort»)
  ].filter((x): x is string => typeof x === "string" && x !== "");
  const adminText = modules.shop
    ? "Produkter, lager, ordrer og kunder"
    : `${adminParts.slice(0, -1).join(", ")}${adminParts.length > 1 ? " og " : ""}${adminParts.at(-1)}`.replace(/^./, (c) => c.toUpperCase());

  return (
    <div className="container mx-auto px-4 py-12 md:py-16">
      <div className="mx-auto max-w-4xl">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-muted-foreground mb-3">Min konto</p>
            <h1 className="font-serif font-normal text-5xl md:text-6xl tracking-tight">Hei, {customer.name}</h1>
          </div>
          <form action={customerSignOut}>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-full border border-red-200 bg-red-50 px-4 py-2 text-sm font-medium text-red-700 transition-colors hover:border-red-300 hover:bg-red-100"
            >
              <LogOut className="h-4 w-4" aria-hidden /> Logg ut
            </button>
          </form>
        </div>

        {(await isAdminEmail(customer.email)) && (
          <Link
            href="/admin"
            className="group mb-6 flex items-center justify-between gap-4 rounded-2xl bg-footer px-5 py-4 text-footer-foreground shadow-sm transition-shadow hover:shadow-md"
          >
            <span className="flex items-center gap-3">
              <LayoutDashboard className="h-5 w-5 shrink-0" aria-hidden />
              <span>
                <span className="block font-medium">Admin</span>
                <span className="block text-sm text-footer-foreground/75">{adminText}</span>
              </span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden />
          </Link>
        )}

        {modules.club && (
        <section className="mb-10" aria-labelledby="kundeklubb">
          {membership ? (
            <div className="grid items-center gap-6 md:grid-cols-[1fr_22rem]">
              <div>
                <h2 id="kundeklubb" className="font-serif text-3xl">Medlemskort</h2>
                {clubOn ? (
                  <p className="mt-2 text-foreground/75">
                    Vis kortet {w.atPlace}, så ser vi at du er medlem.
                    {modules.shop && CLUB_WELCOME_CODE && (
                      <>
                        {" "}Bruk koden <span className="font-mono font-medium">{CLUB_WELCOME_CODE}</span> i handlekurven på første nettordre.
                      </>
                    )}
                  </p>
                ) : (
                <p className="mt-2 text-foreground/75">
                  Vis kortet {w.atPlace} for medlemspris. Bruk koden{" "}
                  <span className="font-mono font-medium">{CLUB_WELCOME_CODE}</span> i handlekurven for 10 % på første nettordre.
                </p>
                )}
                <Link href="/kundeklubb" className="mt-3 inline-flex items-center gap-1.5 text-sm underline underline-offset-4">
                  Se alle fordelene
                </Link>
              </div>
              <MemberCard name={customer.name} since={membership.joinedAt} />
              {/* No SMS where it is not offered, but a yes given before can still be taken back */}
              {(!clubOn || membership.smsConsentAt != null) && (
              <div className="md:col-span-2">
                <SmsSettings phone={membership.phone} consent={membership.smsConsentAt != null} />
              </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-4 rounded-2xl border bg-card p-5 shadow-sm md:flex-row md:items-center md:justify-between md:p-6">
              <div>
                <h2 id="kundeklubb" className="font-serif text-2xl">Bli medlem i {CLUB_NAME}</h2>
                <p className="mt-1 text-sm text-foreground/70">
                  {clubOn ? clubPromise(clubOn) : "Gratis. 10 % på første nettordre, 20 % på første behandling og tilbud på e-post."}{" "}
                  <Link href="/kundeklubb" className="underline underline-offset-2">Les mer</Link>
                </p>
              </div>
              <form action={joinClubAction}>
                <input type="hidden" name="source" value="konto" />
                <Button type="submit" className="w-full rounded-full px-6 md:w-auto">Bli medlem</Button>
              </form>
            </div>
          )}
        </section>
        )}

        {membership && <BonusSection userId={customer.id} />}

        <ul className="grid gap-3 md:grid-cols-3">
          {links.map(({ href, label, text, icon: Icon, external }) => (
            <li key={label}>
              <Link
                href={href}
                {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                className="group flex h-full flex-col rounded-2xl border bg-card p-5 shadow-sm transition-shadow hover:shadow-md"
              >
                <Icon className="h-5 w-5 text-primary" aria-hidden />
                <span className="mt-4 font-serif text-2xl">{label}</span>
                <span className="mt-1 flex-1 text-sm text-foreground/70">{text}</span>
                <ArrowRight className="mt-4 h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>

        <section className="mt-10 rounded-2xl border bg-card p-6 shadow-sm" aria-labelledby="opplysninger">
          <h2 id="opplysninger" className="font-serif text-2xl mb-4">Dine opplysninger</h2>
          <dl className="grid gap-4 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-muted-foreground">Navn</dt>
              <dd className="mt-0.5 font-medium">{customer.name}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">E-post</dt>
              <dd className="mt-0.5 font-medium break-all">{customer.email}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Kunde siden</dt>
              <dd className="mt-0.5 font-medium">{memberSince}</dd>
            </div>
          </dl>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t pt-4 text-sm">
            <div className="max-w-xl">
              <p className="font-medium">Innlogging med Google</p>
              <p className="text-foreground/65">
                {googleLinked
                  ? "Koblet til. Du kan logge inn med «Fortsett med Google»."
                  : customer.emailVerified
                    ? "Logg inn med «Fortsett med Google» neste gang, så kobles Google-kontoen til automatisk."
                    : "Bekreft e-posten din først. Da kobles Google til automatisk første gang du velger «Fortsett med Google»."}
              </p>
            </div>
            {googleLinked ? (
              <span className="rounded-full bg-[#EFF3EC] px-3 py-1 text-xs text-[#4C5F44]">Koblet til</span>
            ) : customer.emailVerified ? (
              <span className="rounded-full bg-[#EFF3EC] px-3 py-1 text-xs text-[#4C5F44]">E-post bekreftet</span>
            ) : (
              <VerifyEmailButton email={customer.email} />
            )}
          </div>
          {bekreftet && customer.emailVerified && (
            <p role="status" className="mt-3 rounded-xl bg-[#EFF3EC] px-4 py-3 text-sm text-[#4C5F44]">
              E-posten er bekreftet.
            </p>
          )}

          {membership && (
            <div className="mt-5 border-t pt-4">
              <LeaveClubButton />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default visitorPage(AccountPage);
