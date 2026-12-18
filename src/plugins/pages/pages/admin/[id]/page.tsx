import Link from "@/components/admin/Link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireAdminPage } from "@/lib/auth/admin";
import { getPageForAdmin } from "../../../api/pages";
import PageForm from "../PageForm";
import DeletePageButton from "../DeletePageButton";
import { siteConstants } from "@/lib/tenant/site-constants";

export const metadata = { title: "Rediger side" };

export default async function EditPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  const page = await getPageForAdmin(Number((await params).id));
  if (!page) notFound();
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/admin/sider" className="mb-4 inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Sider
      </Link>
      <h1 className="mb-6 text-3xl md:text-4xl">{page.title}</h1>
      <PageForm
        host={(await siteConstants()).SITE_HOST.replace(/^www\./, "")}
        initial={{
          id: page.id,
          slug: page.slug,
          title: page.title,
          intro: page.intro,
          image: page.image,
          gallery: page.gallery,
          body: page.body,
          published: page.published,
          inFooter: page.inFooter,
          showContact: page.showContact,
        }}
      />
      <div className="mt-10 border-t pt-6">
        <DeletePageButton id={page.id} title={page.title} />
      </div>
    </div>
  );
}
