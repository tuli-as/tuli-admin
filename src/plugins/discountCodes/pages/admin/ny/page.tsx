import Link from "@/components/admin/Link";
import { ArrowLeft } from "lucide-react";
import { requireAdminPage } from "@/lib/auth/admin";
import DiscountForm from "../DiscountForm";

export const metadata = { title: "Ny rabattkode" };

export default async function NewDiscountPage() {
  await requireAdminPage();
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/admin/rabattkoder" className="mb-4 inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Rabattkoder
      </Link>
      <h1 className="text-3xl md:text-4xl mb-6">Ny rabattkode</h1>
      <DiscountForm
        editing={false}
        initial={{ code: "", description: "", type: "percent", value: "", firstOrderOnly: false, membersOnly: false, minSubtotal: "", maxRedemptions: "", startsAt: "", endsAt: "", active: true }}
      />
    </div>
  );
}
