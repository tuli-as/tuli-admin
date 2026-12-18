import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { safeReturnPath } from "@/lib/auth/customer";
import ResetPasswordForm from "./ResetPasswordForm";
import { visitorPage } from "@/lib/tenant/visitors";

// Reads the address (?…). Said outright, so it also works when no business was built ahead of time (src/lib/tenant/prebuild.ts)
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Glemt passord",
  robots: { index: false, follow: false },
};

async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ neste?: string }> }) {
  const { neste } = await searchParams;
  // After a new password: back to the login page the visitor came from (customer or admin)
  const loginPath = safeReturnPath(neste, "/konto/logg-inn");

  return (
    <div className="container mx-auto px-4 py-12 md:py-20">
      <div className="mx-auto max-w-md">
        <Link href={loginPath} className="mb-6 inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Tilbake til innlogging
        </Link>
        <h1 className="font-serif font-normal text-5xl tracking-tight">Glemt passord</h1>
        <p className="mt-3 text-foreground/75">Vi sender en kode til e-posten din. Med koden velger du et nytt passord.</p>
        <div className="mt-8 rounded-3xl border bg-card p-6 shadow-sm md:p-8">
          <ResetPasswordForm loginPath={loginPath} />
        </div>
      </div>
    </div>
  );
}

export default visitorPage(ForgotPasswordPage);
