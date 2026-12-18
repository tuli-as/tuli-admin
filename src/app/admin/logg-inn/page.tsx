import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/auth/admin";
import { isAuthConfigured } from "@/lib/auth/server";
import LoginForm from "./LoginForm";
import { googleOffered } from "@/lib/auth/google";
import { oauthErrorMessage } from "@/lib/auth/oauth-errors";
import { siteConstants } from "@/lib/tenant/site-constants";
import { getTenant } from "@/lib/tenant/context";

// Reads the session cookie on every request
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Logg inn – admin",
  robots: { index: false, follow: false },
};

export default async function AdminLoginPage({ searchParams }: { searchParams: Promise<{ grunn?: string; feil?: string; error?: string; epost?: string }> }) {
  if (await getAdmin()) redirect("/admin");
  const { grunn, feil, error, epost } = await searchParams;
  const [{ LOGO, BRAND_NAME }, { modules }] = await Promise.all([siteConstants(), getTenant()]);
  if (feil === "google") console.error("[google-auth] admin sign-in failed", { error: error ?? "(no code)" });

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          {LOGO ? (
            <Image src={LOGO} alt={BRAND_NAME} width={90} height={80} className="mx-auto h-14 w-auto" priority />
          ) : (
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-[#e2d6c2] bg-[#efe6d6] font-[family-name:var(--font-alice)] text-3xl text-[#59412a]" aria-hidden>
              {BRAND_NAME.trim().charAt(0).toUpperCase()}
            </span>
          )}
          <h1 className="mt-6 text-3xl">Logg inn</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {modules.shop ? "Nettbutikk og administrasjon" : "Administrasjon"} for {BRAND_NAME}
          </p>
        </div>
        {grunn === "ingen-tilgang" && (
          <p role="alert" className="mb-4 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
            Du er logget inn, men e-posten din har ikke tilgang til admin. Be en av administratorene om å gi deg tilgang.
          </p>
        )}
        {grunn === "bekreft" && (
          <p role="alert" className="mb-4 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
            E-postadressen din er ikke bekreftet ennå. Logg inn med en kode på e-post eller med Google, så er den bekreftet.
          </p>
        )}
        {grunn === "drift" && (
          <p role="alert" className="mb-4 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
            Lenken fra Tuli drift var brukt eller gått ut. Trykk «Åpne admin» i drift igjen.
          </p>
        )}
        {grunn === "app" && (
          <p role="alert" className="mb-4 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
            Innloggingen fra appen var brukt eller gått ut. Gå tilbake til appen og logg inn på nytt.
          </p>
        )}
        {feil === "google" && (
          <p role="alert" className="mb-4 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
            {oauthErrorMessage(error)}
          </p>
        )}
        <div className="rounded-2xl border bg-card p-6">
          {(await isAuthConfigured()) ? (
            <LoginForm google={await googleOffered()} email={typeof epost === "string" && /^[^\s@]+@[^\s@]+$/.test(epost) ? epost.slice(0, 200) : ""} />
          ) : (
            <p className="text-sm text-foreground/75">
              Innlogging er ikke satt opp ennå. NEON_AUTH_BASE_URL og NEON_AUTH_COOKIE_SECRET mangler.
            </p>
          )}
        </div>
        <p className="mt-4 text-center text-sm text-foreground/70">
          Har du fått tilgang, men har ikke passord?{" "}
          <Link href="/admin/logg-inn/kode" className="underline underline-offset-2 hover:text-foreground">
            Få en kode på e-post
          </Link>
          .
        </p>
        <p className="mt-6 text-center text-sm">
          <Link href="/" className="text-foreground/65 hover:text-foreground">← Til nettsiden</Link>
        </p>
      </div>
      <p className="mt-12 text-xs text-muted-foreground">
        Drevet av{" "}
        <a href="https://tuli.no" className="font-[family-name:var(--font-alice)] text-sm text-[#51331b] hover:underline">
          tuli.
        </a>
      </p>
    </main>
  );
}
