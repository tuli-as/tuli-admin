import Link from "@/components/admin/Link";
import { ArrowLeft } from "lucide-react";
import { requireAdminPage } from "@/lib/auth/admin";
import NewsletterForm from "../NewsletterForm";

export const metadata = { title: "Nytt nyhetsbrev" };
export const dynamic = "force-dynamic";

export default async function NewNewsletterPage() {
  await requireAdminPage();
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/admin/nyhetsbrev" className="mb-4 inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Nyhetsbrev
      </Link>
      <h1 className="text-3xl md:text-4xl mb-6">Nytt nyhetsbrev</h1>
      <NewsletterForm initial={{ subject: "", preheader: "", image: "", body: "", buttonLabel: "", buttonUrl: "" }} />
    </div>
  );
}
