import { Mail, MapPin, Phone } from "lucide-react";
import { siteConstants } from "@/lib/tenant/site-constants";

// What visitors see before the business has published its site (tenants.site_published). The admin
// works as usual, and the business publishes under Admin → Innstillinger → Nettside.
// «closed»: the business is no longer live (its subscription to Tuli ended, src/lib/live); open again once paid.

export default async function ComingSoon({ closed = false }: { closed?: boolean }) {
  const c = await siteConstants();
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-6 py-16 text-center">
      <p className="text-xs uppercase tracking-[0.3em] text-muted-foreground">{closed ? "Midlertidig stengt" : "Kommer snart"}</p>
      <h1 className="mt-4 max-w-2xl font-serif text-5xl font-normal tracking-tight text-balance md:text-6xl">{c.BRAND_NAME}</h1>
      <p className="mt-4 max-w-md text-foreground/70">{closed ? "Nettsiden er stengt for øyeblikket." : "Nettsiden er under arbeid."} Ta gjerne kontakt i mellomtiden.</p>
      <ul className="mt-8 space-y-2 text-foreground/80">
        {c.PHONE && (
          <li className="flex items-center justify-center gap-2">
            <Phone className="h-4 w-4" aria-hidden />
            <a href={`tel:${c.PHONE.replace(/\s/g, "")}`}>{c.PHONE}</a>
          </li>
        )}
        {c.EMAIL && (
          <li className="flex items-center justify-center gap-2">
            <Mail className="h-4 w-4" aria-hidden />
            <a href={`mailto:${c.EMAIL}`}>{c.EMAIL}</a>
          </li>
        )}
        {c.ADDRESS && (
          <li className="flex items-center justify-center gap-2">
            <MapPin className="h-4 w-4" aria-hidden /> {c.ADDRESS}
          </li>
        )}
      </ul>
    </main>
  );
}
