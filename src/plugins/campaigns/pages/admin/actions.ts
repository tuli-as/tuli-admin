"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdmin } from "@/lib/auth/admin";
import { parseKronerToOre } from "@/lib/admin/money";
import { CAMPAIGNS_TAG, listCampaigns } from "../../api/campaigns";
import { CAMPAIGN_KINDS, type CampaignKind } from "@/db/schema";
import { findTreatment } from "@/lib/treatments";
import { SALE_SCOPES, saleBadge, type SaleScope } from "../../shared/sale-rules";
import { revalidateSitePath, updateTenantTag } from "@/lib/tenant/cache";

export interface CampaignFormState {
  error?: string;
}

const text = (formData: FormData, key: string, max: number) => String(formData.get(key) ?? "").trim().slice(0, max);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

async function refreshPublicPages() {
  await updateTenantTag(CAMPAIGNS_TAG);
  await revalidateSitePath("/");
  await revalidateSitePath("/kampanjer/behandlinger");
  await revalidateSitePath("/gavekort");
  // A sale changes the prices in the shop
  await revalidateSitePath("/produkter");
  await revalidateSitePath("/admin/kampanjer");
}

/** Optional price in kroner → øre; undefined = invalid */
function optionalPrice(value: string): number | null | undefined {
  if (!value) return null;
  const ore = parseKronerToOre(value);
  return ore != null && ore >= 0 ? ore : undefined;
}

export async function saveCampaign(_prev: CampaignFormState, formData: FormData): Promise<CampaignFormState> {
  await requireAdmin("/admin/kampanjer");
  const id = Number(formData.get("id")) || null;
  const kind = text(formData, "kind", 20) as CampaignKind;
  if (!CAMPAIGN_KINDS.includes(kind)) return { error: "Velg type kampanje." };
  const title = text(formData, "title", 120);
  if (kind === "treatment" && !title) return { error: "Skriv inn en tittel." };

  const treatmentSlug = kind === "treatment" ? text(formData, "treatmentSlug", 80) : "";
  if (treatmentSlug && !(await findTreatment(treatmentSlug))) return { error: "Velg en behandling fra listen." };

  const productSlug = kind === "product" ? text(formData, "productSlug", 200) : "";
  if (kind === "product") {
    const [product] = await getDb()
      .select({ id: schema.products.id })
      .from(schema.products)
      .where(eq(schema.products.slug, productSlug));
    if (!product) return { error: "Velg et produkt fra listen." };
  }

  const image = text(formData, "image", 500);
  if (image && !image.startsWith("https://")) return { error: "Bildet må være en https-adresse." };

  // Only treatment campaigns have their own prices; products use the shop price
  const priceOre = kind === "treatment" ? optionalPrice(text(formData, "price", 12)) : null;
  const compareAtPriceOre = kind === "treatment" ? optionalPrice(text(formData, "compareAtPrice", 12)) : null;
  if (priceOre === undefined || compareAtPriceOre === undefined) return { error: "Priser må være tall, f.eks. 2990." };

  // Gift card campaigns: bonus for every full step bought (100 kr per 1 000 kr)
  const bonusOre = kind === "giftcard" ? optionalPrice(text(formData, "bonus", 12)) : null;
  const bonusStepOre = kind === "giftcard" ? optionalPrice(text(formData, "bonusStep", 12)) : null;
  if (kind === "giftcard") {
    if (!bonusOre || !bonusStepOre) return { error: "Skriv inn bonusen og hvor mye som må kjøpes, f.eks. 100 kr for hver 1000 kr." };
    if (bonusOre >= bonusStepOre) return { error: "Bonusen må være mindre enn beløpet den gis for." };
  }

  // Sales: percent or kroner off, on all products, a category, a brand or chosen ones (src/plugins/campaigns/shared/sale-rules.ts)
  let sale = { salePercent: null as number | null, saleAmountOre: null as number | null, saleScope: "", saleTarget: "" };
  if (kind === "sale") {
    const raw = text(formData, "saleValue", 12).replace(",", ".");
    const unit = text(formData, "saleUnit", 10);
    const scope = text(formData, "saleScope", 10);
    if (!SALE_SCOPES.includes(scope as SaleScope)) return { error: "Velg hva rabatten gjelder." };
    if (unit === "kroner") {
      const ore = parseKronerToOre(raw);
      if (!ore || ore <= 0) return { error: "Skriv inn hvor mange kroner av, f.eks. 100." };
      sale.saleAmountOre = ore;
    } else {
      const percent = Math.round(Number(raw));
      if (!Number.isFinite(percent) || percent < 1 || percent > 90) return { error: "Rabatten må være mellom 1 og 90 %." };
      sale.salePercent = percent;
    }
    const target =
      scope === "kategori" ? text(formData, "saleCategory", 120) : scope === "merke" ? text(formData, "saleBrand", 120) : scope === "varer" ? formData.getAll("saleProducts").map((x) => String(x).replace(/\D/g, "")).filter(Boolean).join(",") : "";
    if (scope !== "alle" && !target) return { error: scope === "varer" ? "Velg minst én vare." : scope === "kategori" ? "Velg kategori." : "Velg merke." };
    sale = { ...sale, saleScope: scope, saleTarget: target.slice(0, 2000) };
  }

  const startsOn = text(formData, "startsOn", 10);
  const endsOn = text(formData, "endsOn", 10);
  if ((startsOn && !DATE.test(startsOn)) || (endsOn && !DATE.test(endsOn))) return { error: "Ugyldig dato." };
  if (startsOn && endsOn && endsOn < startsOn) return { error: "Sluttdatoen kan ikke være før startdatoen." };

  const values = {
    kind,
    productSlug,
    image,
    showOnHome: formData.get("showOnHome") === "on",
    title,
    description: text(formData, "description", 600),
    treatmentSlug,
    priceOre,
    compareAtPriceOre,
    bonusOre,
    bonusStepOre,
    badge: text(formData, "badge", 20) || (kind === "sale" ? saleBadge({ percent: sale.salePercent, amountOre: sale.saleAmountOre }) : ""),
    ...sale,
    startsOn,
    endsOn,
    published: formData.get("published") === "on",
    updatedAt: new Date(),
  };

  const db = getDb();
  if (id) await db.update(schema.campaigns).set(values).where(eq(schema.campaigns.id, id));
  else {
    // New campaigns go last in the carousel
    const all = await listCampaigns();
    await db.insert(schema.campaigns).values({ ...values, position: Math.max(0, ...all.map((c) => c.position)) + 1 });
  }

  await refreshPublicPages();
  redirect("/admin/kampanjer?lagret=1");
}

export async function deleteCampaign(formData: FormData): Promise<void> {
  await requireAdmin("/admin/kampanjer");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return;
  await getDb().delete(schema.campaigns).where(eq(schema.campaigns.id, id));
  await refreshPublicPages();
  redirect("/admin/kampanjer");
}

/** Moves a campaign one step up or down (the order of the home page carousel) */
export async function moveCampaign(formData: FormData): Promise<void> {
  await requireAdmin("/admin/kampanjer");
  const id = Number(formData.get("id"));
  const direction = formData.get("direction") === "up" ? -1 : 1;
  const ordered = await listCampaigns();
  const index = ordered.findIndex((c) => c.id === id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= ordered.length) return;
  [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
  const db = getDb();
  // Rewrite positions 1..n so the order is unambiguous
  await Promise.all(
    ordered.map((c, i) => db.update(schema.campaigns).set({ position: i + 1 }).where(eq(schema.campaigns.id, c.id)))
  );
  await refreshPublicPages();
}
