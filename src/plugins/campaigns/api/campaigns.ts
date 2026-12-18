import "server-only";
import { asc, desc } from "drizzle-orm";
import { getDb, hasDatabase, schema } from "@/db";
import { getProducts } from "@/plugins/shop/api/catalog";
import { findTreatment } from "@/lib/treatments";
import type { GiftCardBonusRule } from "@/plugins/giftCards/shared";
import { formatPrice } from "@/lib/utils";
import { coversProduct, type Sale } from "../shared/sale-rules";
import type { Product } from "@/types/product";
import { tenantCache } from "@/lib/tenant/cache";
import { getSite } from "@/lib/tenant/context";
import { copyText } from "@/lib/tenant/copy";

// Campaigns are entered in Admin → Kampanjer (kinds: see schema.campaigns). Separately, a
// product is "on sale" when it (or one of its variants) has a "førpris" above the price.

export const CAMPAIGNS_TAG = "campaigns";

export type Campaign = typeof schema.campaigns.$inferSelect;
export type CampaignStatus = "aktiv" | "planlagt" | "avsluttet" | "skjult";

/** Today's date in Norway as YYYY-MM-DD (the format of startsOn/endsOn) */
export function todayInOslo(now = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Oslo" }).format(now);
}

export function campaignStatus(c: Pick<Campaign, "published" | "startsOn" | "endsOn">, today = todayInOslo()): CampaignStatus {
  if (!c.published) return "skjult";
  if (c.startsOn && c.startsOn > today) return "planlagt";
  if (c.endsOn && c.endsOn < today) return "avsluttet";
  return "aktiv";
}

export async function listCampaigns(): Promise<Campaign[]> {
  return getDb()
    .select()
    .from(schema.campaigns)
    .orderBy(asc(schema.campaigns.position), desc(schema.campaigns.createdAt));
}

const loadCampaigns = tenantCache(async () => listCampaigns(), ["campaigns"], {
  revalidate: 300,
  tags: [CAMPAIGNS_TAG],
});

/** Campaigns running today (all kinds), in the admin's order */
export async function activeCampaigns(): Promise<Campaign[]> {
  if (!hasDatabase()) return [];
  const today = todayInOslo();
  return (await loadCampaigns()).filter((c) => campaignStatus(c, today) === "aktiv");
}

/** Treatment campaigns running today, for /kampanjer/behandlinger */
export async function activeTreatmentCampaigns(): Promise<Campaign[]> {
  return (await activeCampaigns()).filter((c) => c.kind === "treatment");
}

/** The bonus on gift cards bought today: the first active gift card campaign, in the admin's order */
export async function activeGiftCardBonus(): Promise<GiftCardBonusRule | null> {
  const c = (await activeCampaigns()).find((c) => c.kind === "giftcard" && (c.bonusOre ?? 0) > 0 && (c.bonusStepOre ?? 0) > 0);
  return c ? { campaignId: c.id, bonusOre: c.bonusOre!, stepOre: c.bonusStepOre!, endsOn: c.endsOn } : null;
}

/** Default title for a gift card campaign: "Få 100 kr ekstra for hver 1 000 kr i gavekort" */
export function giftCardCampaignTitle(c: Pick<Campaign, "title" | "bonusOre" | "bonusStepOre">): string {
  if (c.title) return c.title;
  if (!c.bonusOre || !c.bonusStepOre) return "Gavekort";
  return `Få ${formatPrice(c.bonusOre / 100)} ekstra for hver ${formatPrice(c.bonusStepOre / 100)} i gavekort`;
}

/** The bonus as a share of the gift card, for the badge: "+10 %" */
export function giftCardBonusBadge(c: Pick<Campaign, "bonusOre" | "bonusStepOre">): string {
  return c.bonusOre && c.bonusStepOre ? `+${Math.round((c.bonusOre / c.bonusStepOre) * 100)} %` : "";
}

export function isOnSale(p: Product): boolean {
  const reduced = (price: number, before?: number) => before != null && before > price;
  return reduced(p.price, p.compareAtPrice) || p.variants.some((v) => reduced(v.price, v.compareAtPrice));
}

/** The product's (or variant's) price with the biggest discount, as a share 0–1 */
export function bestOffer(p: Product): { price: number; before?: number; discount: number } {
  const pairs = [{ price: p.price, before: p.compareAtPrice }, ...p.variants.map((v) => ({ price: v.price, before: v.compareAtPrice }))];
  return pairs
    .map(({ price, before }) => ({ price, before, discount: before && before > price ? (before - price) / before : 0 }))
    .reduce((best, o) => (o.discount > best.discount ? o : best));
}

/** Products on sale that can be bought, biggest discount first (admin overview) */
export async function productsOnSale(): Promise<Product[]> {
  return (await getProducts())
    .filter((p) => p.inStock && isOnSale(p))
    .sort((a, b) => bestOffer(b).discount - bestOffer(a).discount);
}

/** "31. oktober" style end date for the cards */
export function formatCampaignDate(day: string): string {
  return new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
}

/** A campaign ready to show as a card in the home page carousel */
export interface HomeCampaignCard {
  key: string;
  kind: "treatment" | "product" | "giftcard";
  /** Small line above the title: "Behandlinger · Biostimulerende" / "Nettbutikk · Colorescience" */
  eyebrow: string;
  title: string;
  price?: number;
  before?: number;
  /** "fra" in front of the price for products with variants */
  pricePrefix?: string;
  badge: string;
  image: string;
  /** Category of the treatment, for the card colour and icon when there is no image */
  treatmentGroup?: { slug: string; color?: string; icon?: string };
  endsOn: string;
  href: string;
}

const percent = (share: number) => `${Math.round(share * 100)} %`;

function productCard(product: Product, c: Campaign): HomeCampaignCard {
  const offer = bestOffer(product);
  return {
    key: `c${c.id}-${product.id}`,
    kind: "product",
    eyebrow: ["Nettbutikk", product.brand].filter(Boolean).join(" · "),
    title: c.kind === "product" && c.title ? c.title : product.name,
    price: offer.price,
    before: offer.before,
    pricePrefix: product.variants.length > 1 ? "fra" : undefined,
    badge: c.badge || (offer.discount > 0 ? `−${percent(offer.discount)}` : ""),
    image: (c.kind === "product" && c.image) || product.images[0] || "",
    endsOn: c.endsOn,
    href: `/produkter/${product.slug}`,
  };
}

/**
 * The cards for the home page carousel: active campaigns marked "Vis på forsiden", in the
 * admin's order. "Alle tilbud" becomes one card per product with a "førpris".
 */
export async function homeCampaignCards(): Promise<HomeCampaignCard[]> {
  const [campaigns, products, site] = await Promise.all([activeCampaigns(), getProducts(), getSite()]);
  const onSale = products.filter((p) => p.inStock && isOnSale(p)).sort((a, b) => bestOffer(b).discount - bestOffer(a).discount);
  const cards: HomeCampaignCard[] = [];
  const shownProducts = new Set<string>();

  for (const c of campaigns.filter((c) => c.showOnHome)) {
    if (c.kind === "treatment") {
      const found = c.treatmentSlug ? await findTreatment(c.treatmentSlug) : null;
      cards.push({
        key: `c${c.id}`,
        kind: "treatment",
        eyebrow: ["Behandlinger", found?.group.shortName].filter(Boolean).join(" · "),
        title: c.title,
        price: c.priceOre != null ? c.priceOre / 100 : undefined,
        before: c.compareAtPriceOre != null ? c.compareAtPriceOre / 100 : undefined,
        badge: c.badge,
        image: c.image,
        treatmentGroup: found ? { slug: found.group.slug, color: found.group.color, icon: found.group.icon } : undefined,
        endsOn: c.endsOn,
        href: `/kampanjer/behandlinger#kampanje-${c.id}`,
      });
    } else if (c.kind === "giftcard") {
      cards.push({
        key: `c${c.id}`,
        kind: "giftcard",
        eyebrow: "Gavekort",
        title: giftCardCampaignTitle(c),
        badge: c.badge || giftCardBonusBadge(c),
        image: c.image || copyText(site, "gavekort.bilde"),
        endsOn: c.endsOn,
        href: "/gavekort#kjop",
      });
    } else {
      // A sale: its products, now at the sale price (src/plugins/campaigns/api/sales.ts), the biggest discount first, at most 8
      const sale: Sale | null = c.kind === "sale" ? { id: c.id, percent: c.salePercent, amountOre: c.saleAmountOre, scope: c.saleScope as Sale["scope"], target: c.saleTarget } : null;
      const list = sale
        ? onSale.filter((p) => coversProduct(sale, { id: p.id, categorySlug: p.categorySlug, brandSlug: p.brandSlug })).slice(0, 8)
        : c.kind === "product"
          ? products.filter((p) => p.slug === c.productSlug && p.inStock)
          : onSale;
      for (const product of list) {
        // A product can be both featured on its own and on sale: show it once
        if (shownProducts.has(product.slug)) continue;
        shownProducts.add(product.slug);
        cards.push(productCard(product, c));
      }
    }
  }
  return cards;
}
