import { Plus } from "lucide-react";
import { requireAdminPage } from "@/lib/auth/admin";
import { LOW_STOCK, isSoldOut, listAdminBrands, listProductRows } from "../../../api/admin-products";
import { AttentionChips, FilterTabs, ListCard, PageAction, PageHeader, SearchField, Toolbar } from "@/components/admin/page-kit";
import ProductRows, { type ProductRow } from "./ProductRows";

export const metadata = { title: "Produkter" };

const FILTERS = [
  { value: "", label: "Alle" },
  { value: "utsolgt", label: "Utsolgt" },
  { value: "lavt", label: "Lavt lager" },
  { value: "skjult", label: "Skjult" },
];

interface Props {
  searchParams: Promise<{ q?: string; status?: string; slettet?: string }>;
}

export default async function AdminProductsPage({ searchParams }: Props) {
  await requireAdminPage();
  const { q, status, slettet } = await searchParams;
  const [allProducts, brands] = await Promise.all([listProductRows(), listAdminBrands()]);
  const brandName = (slug: string | null) => brands.find((b) => b.slug === slug)?.name ?? "";

  const query = q?.trim().toLowerCase();
  const products = allProducts.filter((p) => {
    if (query && ![p.name, p.slug, brandName(p.brandSlug)].some((f) => f.toLowerCase().includes(query))) return false;
    if (status === "utsolgt") return p.published && isSoldOut(p);
    if (status === "lavt") return p.stock != null && p.stock > 0 && p.stock <= LOW_STOCK;
    if (status === "skjult") return !p.published;
    return true;
  });

  // Only what each row shows, worked out here (isSoldOut and the brands are server code)
  const rows: ProductRow[] = products.map((p) => ({
    id: p.id,
    name: p.name,
    brand: brandName(p.brandSlug),
    image: p.image,
    priceOre: p.priceOre,
    stock: p.stock,
    variants: p.variants,
    published: p.published,
    soldOut: isSoldOut(p),
    low: p.stock != null && p.stock > 0 && p.stock <= LOW_STOCK,
  }));

  const filterHref = (value: string) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (value) params.set("status", value);
    const qs = params.toString();
    return qs ? `/admin/produkter?${qs}` : "/admin/produkter";
  };

  const hidden = allProducts.filter((p) => !p.published).length;
  const soldOut = allProducts.filter((p) => p.published && isSoldOut(p)).length;
  const lowStock = allProducts.filter((p) => p.stock != null && p.stock > 0 && p.stock <= LOW_STOCK).length;
  const narrowed = Boolean(query || status);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Produkter"
        summary={`${allProducts.length} produkter · ${hidden} skjult`}
        actions={
          <>
            <PageAction href="/admin/produkter/kategorier">Kategorier</PageAction>
            <PageAction href="/admin/produkter/merker">Merker</PageAction>
            <PageAction href="/admin/produkter/ny" primary>
              <Plus className="h-4 w-4" aria-hidden /> Nytt produkt
            </PageAction>
          </>
        }
      />

      {slettet && (
        <p role="status" className="mb-5 rounded-xl border bg-card px-4 py-3 text-sm">
          Produktet er slettet.
        </p>
      )}

      <AttentionChips
        items={[
          { n: soldOut, label: "utsolgt", href: filterHref("utsolgt"), warn: true },
          { n: lowStock, label: "med lavt lager", href: filterHref("lavt"), warn: true, title: `${LOW_STOCK} eller færre igjen` },
        ]}
      />

      <Toolbar end={narrowed ? `${products.length} av ${allProducts.length}` : undefined}>
        <SearchField placeholder="Søk på navn eller merke" label="Søk i produkter" defaultValue={q} keep={{ status }} />
        <FilterTabs label="Vis produkter" items={FILTERS.map((f) => ({ href: filterHref(f.value), label: f.label, active: (status ?? "") === f.value }))} />
      </Toolbar>

      <ListCard>
        <ProductRows rows={rows} none={allProducts.length === 0} />
      </ListCard>
      {allProducts.length > 0 && <p className="mt-3 text-xs text-muted-foreground">Skriv inn nytt lagerantall og trykk Enter. Tomt felt betyr at lageret ikke telles.</p>}
    </div>
  );
}
