import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCustomer, safeReturnPath } from "@/lib/auth/customer";
import { isAuthConfigured } from "@/lib/auth/server";
import AccountForm from "./AccountForm";
import { getSite, getTenant } from "@/lib/tenant/context";
import { siteConstants } from "@/lib/tenant/site-constants";
import { googleOffered } from "@/lib/auth/google";
import { oauthErrorMessage } from "@/lib/auth/oauth-errors";
import { getBonusSettings } from "@/plugins/club/api/bonus";
import { clubPromise } from "@/components/club/club-text";
import { visitorPage } from "@/lib/tenant/visitors";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Logg inn",
  robots: { index: false, follow: false },
};

interface Props {
  searchParams: Promise<{ neste?: string; ny?: string; klubb?: string; feil?: string; error?: string }>;
}

async function CustomerLoginPage({ searchParams }: Props) {
  const { neste, ny, klubb, feil, error } = await searchParams;
  if (feil === "google") console.error("[google-auth] customer sign-in failed", { error: error ?? "(no code)" });
  const next = safeReturnPath(neste);
  if (await getCustomer()) redirect(next);
  const [{ modules }, site, { BRAND_NAME, CLUB_NAME }] = await Promise.all([getTenant(), getSite(), siteConstants()]);
  // A business that chose its trade at sign-up says what the account is for and what the club gives, from
  // what is switched on (simulering 2026-11-29, F8 and V12); those set up by Tuli (no industry) as before
  const chosen = Boolean(site.industry);
  const mine = [modules.booking && "timene dine", modules.courses && "kursene dine", modules.shop && "ordrene dine", modules.club && "medlemskortet ditt"].filter((x) => x !== false);
  const lead = !chosen
    ? "Logg inn for å se ordrene dine og følge med på leveringen."
    : mine.length
      ? `Logg inn for å se ${mine.length > 1 ? `${mine.slice(0, -1).join(", ")} og ${mine.at(-1)}` : mine[0]}.`
      : "Logg inn på kontoen din.";
  const clubOn = chosen && modules.club ? { bonus: Boolean(modules.shop) && (await getBonusSettings()).enabled, newsletter: Boolean(modules.newsletter) } : null;

  return (
    <div className="container mx-auto px-4 py-12 md:py-20">
      <div className="mx-auto grid max-w-5xl items-start gap-10 md:grid-cols-2 lg:gap-20">
        <div className="md:pt-6">
          <p className="text-xs uppercase tracking-[0.3em] text-muted-foreground mb-3">Min konto</p>
          <h1 className="font-serif font-normal text-5xl md:text-6xl tracking-tight text-balance mb-5">
            Velkommen til {BRAND_NAME}
          </h1>
          <p className="text-foreground/75 leading-relaxed">
            {lead} Har du ikke
            konto, tar det under ett minutt å lage en.
          </p>
        </div>

        <div className="rounded-3xl border bg-card p-6 shadow-sm md:p-8">
          {feil === "google" && (
            <p role="alert" className="mb-5 rounded-xl bg-[#F7EEEB] px-4 py-3 text-sm text-[#7A4A42]">
              {oauthErrorMessage(error)}
            </p>
          )}
          {(await isAuthConfigured()) ? (
            <AccountForm
              google={await googleOffered()}
              next={next}
              initialMode={ny || klubb ? "register" : "login"}
              clubHighlight={Boolean(klubb)}
              clubName={modules.club ? CLUB_NAME : null}
              {...(clubOn ? { clubText: clubPromise(clubOn), sms: false } : {})}
            />
          ) : (
            <p className="text-foreground/75">Innlogging er ikke tilgjengelig akkurat nå.</p>
          )}
          <p className="mt-6 text-center text-xs text-muted-foreground">
            Ved å opprette konto godtar du våre{" "}
            <Link href="/salgsbetingelser" className="underline underline-offset-2">salgsbetingelser</Link> og{" "}
            <Link href="/personvern" className="underline underline-offset-2">personvernerklæring</Link>.
          </p>
        </div>
      </div>
    </div>
  );
}

export default visitorPage(CustomerLoginPage);
