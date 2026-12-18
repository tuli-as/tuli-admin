import Image from "next/image";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { siteConstants } from "@/lib/tenant/site-constants";

/** The frame of the admin's login pages: the business's logo, a heading, a card, and back to the login */
export default async function AuthShell({ title, intro, children, back = true }: { title: string; intro?: React.ReactNode; children: React.ReactNode; back?: boolean }) {
  const { LOGO, BRAND_NAME } = await siteConstants();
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
          <h1 className="mt-6 text-3xl">{title}</h1>
          {intro && <p className="mt-1 text-sm text-muted-foreground">{intro}</p>}
        </div>
        <div className="rounded-2xl border bg-card p-6">{children}</div>
        {back && (
          <p className="mt-6 text-center text-sm">
            <Link href="/admin/logg-inn" className="inline-flex items-center gap-1.5 text-foreground/65 hover:text-foreground">
              <ArrowLeft className="h-4 w-4" aria-hidden /> Tilbake til innlogging
            </Link>
          </p>
        )}
      </div>
    </main>
  );
}
