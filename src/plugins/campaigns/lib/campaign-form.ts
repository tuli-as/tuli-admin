import { oreToKronerInput } from "@/lib/admin/money";
import { isOnSale, type Campaign } from "../api/campaigns";
import { getBrands, getCategories, getProducts } from "@/plugins/shop/api/catalog";
import type { CampaignKind } from "@/db/schema";
import type { TenantModules } from "@/lib/tenant/types";
import type { CampaignFormValues } from "../pages/admin/CampaignForm";

export function campaignToForm(c: Campaign): CampaignFormValues {
  return {
    id: c.id,
    kind: c.kind,
    productSlug: c.productSlug,
    image: c.image,
    showOnHome: c.showOnHome,
    title: c.title,
    description: c.description,
    treatmentSlug: c.treatmentSlug,
    price: oreToKronerInput(c.priceOre),
    compareAtPrice: oreToKronerInput(c.compareAtPriceOre),
    bonus: oreToKronerInput(c.bonusOre),
    bonusStep: oreToKronerInput(c.bonusStepOre),
    badge: c.badge,
    startsOn: c.startsOn,
    endsOn: c.endsOn,
    published: c.published,
    saleUnit: c.saleAmountOre ? "kroner" : "prosent",
    saleValue: c.saleAmountOre ? oreToKronerInput(c.saleAmountOre) : c.salePercent ? String(c.salePercent) : "",
    saleScope: c.saleScope || "alle",
    saleTarget: c.saleTarget,
  };
}

export const emptyCampaign: CampaignFormValues = {
  kind: "treatment",
  productSlug: "",
  image: "",
  showOnHome: true,
  title: "",
  description: "",
  treatmentSlug: "",
  price: "",
  compareAtPrice: "",
  bonus: "100",
  bonusStep: "1000",
  badge: "",
  startsOn: "",
  endsOn: "",
  published: true,
  saleUnit: "prosent",
  saleValue: "",
  saleScope: "alle",
  saleTarget: "",
};

/** Published products for the campaign form's select, marked when they are on sale */
export async function productOptions() {
  return (await getProducts())
    .map((p) => ({ id: p.id, slug: p.slug, name: p.brand ? `${p.name} – ${p.brand}` : p.name, onSale: isOnSale(p) }))
    .sort((a, b) => Number(b.onSale) - Number(a.onSale) || a.name.localeCompare(b.name, "nb"));
}

/** The categories and brands that have products, for a sale on one of them */
export async function saleTargets() {
  const [categories, brands, products] = await Promise.all([getCategories(), getBrands(), getProducts()]);
  const used = (key: "categorySlug" | "brandSlug") => new Set(products.map((p) => p[key]).filter(Boolean));
  const cats = used("categorySlug");
  const brs = used("brandSlug");
  return {
    categories: categories.filter((c) => cats.has(c.slug)).map((c) => ({ slug: c.slug, name: c.name })),
    brands: brands.filter((b) => brs.has(b.slug)).map((b) => ({ slug: b.slug, name: b.name })),
  };
}

/** The kinds a business can use, from what it has switched on; a new campaign starts with the first */
export function campaignKinds(modules: TenantModules): CampaignKind[] {
  return [
    ...(modules.shop ? (["sale", "product", "shop"] as const) : []),
    ...(modules.treatments || modules.booking ? (["treatment"] as const) : []),
    ...(modules.giftCards ? (["giftcard"] as const) : []),
  ];
}
