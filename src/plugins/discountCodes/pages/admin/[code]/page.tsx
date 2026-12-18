import Link from "@/components/admin/Link";
import { notFound } from "next/navigation";
import { ArrowLeft, Trash2 } from "lucide-react";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdminPage } from "@/lib/auth/admin";
import { redemptions } from "../../../api/discounts";
import DiscountForm from "../DiscountForm";
import { deleteDiscount } from "../actions";

export const metadata = { title: "Rabattkode" };

const osloDate = (d: Date | null) => (d ? new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Oslo" }).format(d) : "");

export default async function EditDiscountPage({ params }: { params: Promise<{ code: string }> }) {
  await requireAdminPage();
  const code = decodeURIComponent((await params).code);
  const [d] = await getDb().select().from(schema.discountCodes).where(eq(schema.discountCodes.code, code));
  if (!d) notFound();
  const used = await redemptions(d.code);

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/admin/rabattkoder" className="mb-4 inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Rabattkoder
      </Link>
      <h1 className="font-mono text-4xl mb-1">{d.code}</h1>
      <p className="mb-6 text-sm text-foreground/70">Brukt i {used} betalte ordrer.</p>
      <DiscountForm
        editing
        initial={{
          code: d.code,
          description: d.description,
          type: d.percentOff ? "percent" : "amount",
          value: d.percentOff ? String(d.percentOff) : String((d.amountOffOre ?? 0) / 100),
          firstOrderOnly: d.firstOrderOnly,
          membersOnly: d.membersOnly,
          minSubtotal: d.minSubtotalOre ? String(d.minSubtotalOre / 100) : "",
          maxRedemptions: d.maxRedemptions != null ? String(d.maxRedemptions) : "",
          startsAt: osloDate(d.startsAt),
          endsAt: osloDate(d.endsAt),
          active: d.active,
        }}
      />
      <form action={deleteDiscount} className="mt-6">
        <input type="hidden" name="code" value={d.code} />
        <button type="submit" className="inline-flex items-center gap-1.5 text-sm text-danger hover:underline underline-offset-4">
          <Trash2 className="h-4 w-4" aria-hidden /> {used > 0 ? "Slå av koden (den er brukt, så den beholdes i historikken)" : "Slett rabattkoden"}
        </button>
      </form>
    </div>
  );
}
