import Image from "next/image";
import { PageAction, PageHeader } from "@/components/admin/page-kit";
import Link from "@/components/admin/Link";
import { ArrowLeft, CheckCircle2, Plus } from "lucide-react";
import { sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdminPage } from "@/lib/auth/admin";
import { listAdminBrands } from "../../../../api/admin-products";

export const metadata = { title: "Merker" };

export default async function AdminBrandsPage({ searchParams }: { searchParams: Promise<{ lagret?: string }> }) {
  await requireAdminPage();
  const [{ lagret }, brands, counts] = await Promise.all([
    searchParams,
    listAdminBrands(),
    getDb().select({ slug: schema.products.brandSlug, n: sql<number>`count(*)::int` }).from(schema.products).groupBy(schema.products.brandSlug),
  ]);
  const count = (slug: string) => counts.find((c) => c.slug === slug)?.n ?? 0;

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/admin/produkter" className="mb-4 inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Produkter
      </Link>
      <PageHeader
        title="Merker"
        summary={<>Hvert merke får sin egen side i nettbutikken.</>}
        actions={
          <PageAction href="/admin/produkter/merker/ny" primary>
            <Plus className="h-4 w-4" aria-hidden /> Nytt merke
          </PageAction>
        }
      />
      {lagret && (
        <p role="status" className="mb-4 flex items-center gap-2 rounded-xl bg-ok-soft px-4 py-3 text-sm text-ok">
          <CheckCircle2 className="h-4 w-4" aria-hidden /> Merket er lagret.
        </p>
      )}
      <ul className="glass-kort rounded-[22px] divide-y overflow-hidden">
        {brands.map((b) => (
          <li key={b.slug}>
            <Link href={`/admin/produkter/merker/${b.slug}`} className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-secondary/50">
              <span className="relative h-10 w-14 shrink-0 overflow-hidden rounded-lg border bg-white">
                {b.logo && <Image src={b.logo} alt="" width={56} height={56} className="h-full w-full object-contain p-1" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{b.name}</span>
                <span className="block text-xs text-foreground/60">{count(b.slug)} produkter</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
