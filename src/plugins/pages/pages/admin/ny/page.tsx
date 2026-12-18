import Link from "@/components/admin/Link";
import { ArrowLeft } from "lucide-react";
import { requireAdminPage } from "@/lib/auth/admin";
import { ownTextFor } from "../../../shared/own-texts";
import PageForm from "../PageForm";
import { siteConstants } from "@/lib/tenant/site-constants";

export const metadata = { title: "Ny side" };

/** ?tekst=personvern: the business's own text in place of the platform's (own-texts.ts) */
export default async function NewPage({ searchParams }: { searchParams: Promise<{ tekst?: string }> }) {
  await requireAdminPage();
  const own = ownTextFor((await searchParams).tekst);
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/admin/sider" className="mb-4 inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Sider
      </Link>
      <h1 className="mb-6 text-3xl md:text-4xl">{own?.title ?? "Ny side"}</h1>
      <PageForm
        host={(await siteConstants()).SITE_HOST.replace(/^www\./, "")}
        initial={{ slug: own?.slug ?? "", title: own?.title ?? "", intro: "", image: "", gallery: [], body: "", published: false, inFooter: !own, showContact: !own }}
      />
    </div>
  );
}
