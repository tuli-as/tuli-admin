import Link from "@/components/admin/Link";
import { ArrowLeft } from "lucide-react";
import { requireAdminPage } from "@/lib/auth/admin";
import ArticleForm from "../ArticleForm";
import { emptyArticle } from "../form-values";
import { siteConstants } from "@/lib/tenant/site-constants";

export const metadata = { title: "Ny artikkel" };

export default async function NewArticlePage() {
  const admin = await requireAdminPage();
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/admin/blogg" className="mb-4 inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Blogg
      </Link>
      <h1 className="text-3xl md:text-4xl mb-6">Ny artikkel</h1>
      <ArticleForm host={(await siteConstants()).SITE_HOST.replace(/^www\./, "")} initial={emptyArticle(admin.name.includes("@") ? "" : admin.name)} />
    </div>
  );
}
