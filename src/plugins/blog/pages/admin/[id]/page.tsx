import Link from "@/components/admin/Link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireAdminPage } from "@/lib/auth/admin";
import { getArticleForAdmin } from "../../../api/articles";
import ArticleForm from "../ArticleForm";
import DeleteArticleButton from "../DeleteArticleButton";
import { articleToForm } from "../form-values";
import { siteConstants } from "@/lib/tenant/site-constants";

export const metadata = { title: "Rediger artikkel" };

export default async function EditArticlePage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  const { id } = await params;
  const article = Number.isInteger(Number(id)) ? await getArticleForAdmin(Number(id)) : null;
  if (!article) notFound();

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/admin/blogg" className="mb-4 inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Blogg
      </Link>
      <h1 className="text-3xl md:text-4xl mb-6">{article.title}</h1>
      <ArticleForm host={(await siteConstants()).SITE_HOST.replace(/^www\./, "")} initial={articleToForm(article)} />
      <div className="mt-6">
        <DeleteArticleButton id={article.id} title={article.title} />
      </div>
    </div>
  );
}
