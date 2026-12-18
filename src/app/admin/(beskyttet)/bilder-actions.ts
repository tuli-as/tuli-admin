"use server";

import { CATALOG_TAG } from "@/plugins/shop/api/catalog";
import { asc, eq, gt } from "drizzle-orm";
import { copyImageToBlob as copyToBlob, isShopifyImage } from "@/lib/copy-image";
import { getDb, schema } from "@/db";
import { requireAdmin } from "@/lib/auth/admin";
import { revalidateSitePath, updateTenantTag } from "@/lib/tenant/cache";
import { tenantSecret } from "@/lib/tenant/context";

// Copies product images from Shopify's CDN to our own Vercel Blob store, so they keep
// working after the Shopify store is closed. Runs in small batches (the admin page calls
// it repeatedly) to stay well within the serverless time limit.

export interface ShopifyImageStatus {
  products: number;
  images: number;
}

export async function getShopifyImageStatus(): Promise<ShopifyImageStatus> {
  await requireAdmin();
  const rows = await getDb().select({ images: schema.products.images }).from(schema.products);
  const withShopify = rows.map((r) => r.images.filter(isShopifyImage).length).filter((n) => n > 0);
  return { products: withShopify.length, images: withShopify.reduce((a, b) => a + b, 0) };
}

export interface MigrationBatchResult {
  error?: string;
  migrated: number;
  failed: number;
  /** Continue from this product id; null when there is nothing left */
  nextCursor: number | null;
}

export async function migrateShopifyImages(cursor: number, batchSize = 6): Promise<MigrationBatchResult> {
  await requireAdmin();
  if (!(await tenantSecret("BLOB_READ_WRITE_TOKEN"))) {
    return { error: "Bildelagring er ikke satt opp.", migrated: 0, failed: 0, nextCursor: null };
  }

  const db = getDb();
  const products = await db
    .select({ id: schema.products.id, slug: schema.products.slug, images: schema.products.images })
    .from(schema.products)
    .where(gt(schema.products.id, cursor))
    .orderBy(asc(schema.products.id));
  const batch = products.filter((p) => p.images.some(isShopifyImage)).slice(0, batchSize);
  if (batch.length === 0) return { migrated: 0, failed: 0, nextCursor: null };

  let migrated = 0;
  let failed = 0;
  for (const product of batch) {
    // One image at a time with a retry: products with many images (up to 22) made
    // parallel downloads fail now and then
    const images: string[] = [];
    for (const [i, url] of product.images.entries()) {
      if (!isShopifyImage(url)) {
        images.push(url);
        continue;
      }
      const copied = (await copyToBlob(url, `produkter/${product.slug}-${i + 1}`)) ?? (await copyToBlob(url, `produkter/${product.slug}-${i + 1}`));
      if (copied) migrated++;
      else failed++;
      images.push(copied ?? url); // keep the old address if it failed; it works while Shopify is open
    }
    await db.update(schema.products).set({ images }).where(eq(schema.products.id, product.id));
  }

  await updateTenantTag(CATALOG_TAG);
  await revalidateSitePath("/", "layout");
  return { migrated, failed, nextCursor: batch[batch.length - 1].id };
}
