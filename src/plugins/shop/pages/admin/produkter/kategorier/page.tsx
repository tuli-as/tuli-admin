import Image from "next/image";
import { PageAction, PageHeader } from "@/components/admin/page-kit";
import Link from "@/components/admin/Link";
import { ArrowDown, ArrowLeft, ArrowUp, CheckCircle2, Plus } from "lucide-react";
import { sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdminPage } from "@/lib/auth/admin";
import { listAdminCategories } from "../../../../api/admin-products";
import { moveCategory } from "../katalog-actions";

export const metadata = { title: "Kategorier" };

const GROUPS = [
  { label: "Under Ansikt", match: (parent: string) => parent === "Ansikt" },
  { label: "Under Kropp", match: (parent: string) => parent === "Kropp" },
  { label: "Egne faner (rekkefølgen er fanenes rekkefølge)", match: (parent: string) => parent === "" },
];

export default async function AdminCategoriesPage({ searchParams }: { searchParams: Promise<{ lagret?: string }> }) {
  await requireAdminPage();
  const [{ lagret }, categories, counts] = await Promise.all([
    searchParams,
    listAdminCategories(),
    getDb()
      .select({ slug: schema.products.categorySlug, n: sql<number>`count(*)::int` })
      .from(schema.products)
      .groupBy(schema.products.categorySlug),
  ]);
  const count = (slug: string) => counts.find((c) => c.slug === slug)?.n ?? 0;
  const other = categories.filter((c) => !GROUPS.some((g) => g.match(c.parentCategory)));

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/admin/produkter" className="mb-4 inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Produkter
      </Link>
      <PageHeader
        title="Kategorier"
        summary={<>Fanene og underkategoriene i nettbutikken. Pilene styrer rekkefølgen.</>}
        actions={
          <PageAction href="/admin/produkter/kategorier/ny" primary>
            <Plus className="h-4 w-4" aria-hidden /> Ny kategori
          </PageAction>
        }
      />
      {lagret && (
        <p role="status" className="mb-4 flex items-center gap-2 rounded-xl bg-ok-soft px-4 py-3 text-sm text-ok">
          <CheckCircle2 className="h-4 w-4" aria-hidden /> Kategorien er lagret.
        </p>
      )}
      <div className="space-y-6">
        {[...GROUPS.map((g) => ({ label: g.label, items: categories.filter((c) => g.match(c.parentCategory)) })), { label: "Annet", items: other }]
          .filter((g) => g.items.length > 0)
          .map((g) => (
            <section key={g.label} aria-label={g.label}>
              <h2 className="mb-2 text-[15px]">{g.label}</h2>
              <ul className="glass-kort rounded-[22px] divide-y overflow-hidden">
                {g.items.map((c, i) => (
                  <li key={c.slug} className="flex items-center gap-3 px-4 py-2.5">
                    <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border bg-secondary">
                      {c.image && <Image src={c.image} alt="" width={40} height={40} className="h-full w-full object-cover" />}
                    </span>
                    <Link href={`/admin/produkter/kategorier/${c.slug}`} className="min-w-0 flex-1 hover:underline underline-offset-4">
                      <span className="block truncate font-medium">{c.name}</span>
                      <span className="block text-xs text-foreground/60">{count(c.slug)} produkter</span>
                    </Link>
                    {g.items.length > 1 && (
                      <span className="flex shrink-0">
                        {(["up", "down"] as const).map((direction) => (
                          <form key={direction} action={moveCategory}>
                            <input type="hidden" name="slug" value={c.slug} />
                            <input type="hidden" name="direction" value={direction} />
                            <button
                              type="submit"
                              disabled={direction === "up" ? i === 0 : i === g.items.length - 1}
                              aria-label={direction === "up" ? `Flytt ${c.name} opp` : `Flytt ${c.name} ned`}
                              className="rounded-lg p-1.5 text-foreground/60 hover:bg-secondary hover:text-foreground disabled:opacity-25"
                            >
                              {direction === "up" ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />}
                            </button>
                          </form>
                        ))}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
      </div>
    </div>
  );
}
