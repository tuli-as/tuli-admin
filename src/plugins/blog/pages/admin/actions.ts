"use server";

import { redirect } from "next/navigation";
import { and, eq, ne } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdmin } from "@/lib/auth/admin";
import { ARTICLES_TAG } from "../../api/articles";
import { cleanArticleHtml } from "@/lib/article-html";
import { slugify } from "@/lib/utils";
import { revalidateSitePath, updateTenantTag } from "@/lib/tenant/cache";

export interface ArticleFormState {
  error?: string;
}

const text = (formData: FormData, key: string, max: number) => String(formData.get(key) ?? "").trim().slice(0, max);

async function refresh(slug?: string) {
  await updateTenantTag(ARTICLES_TAG);
  await revalidateSitePath("/blogg");
  if (slug) await revalidateSitePath(`/blogg/${slug}`);
  await revalidateSitePath("/sitemap.xml");
  await revalidateSitePath("/admin/blogg");
}

async function uniqueSlug(base: string, exceptId?: number): Promise<string> {
  const db = getDb();
  let slug = base || "artikkel";
  for (let i = 2; ; i++) {
    const clash = await db
      .select({ id: schema.articles.id })
      .from(schema.articles)
      .where(exceptId ? and(eq(schema.articles.slug, slug), ne(schema.articles.id, exceptId)) : eq(schema.articles.slug, slug));
    if (!clash.length) return slug;
    slug = `${base}-${i}`;
  }
}

/** "2026-10-06" as noon Norwegian time, so the date never slips a day */
function parseDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T12:00:00+02:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function saveArticle(_prev: ArticleFormState, formData: FormData): Promise<ArticleFormState> {
  await requireAdmin("/admin/blogg");
  const db = getDb();
  const id = Number(formData.get("id")) || null;
  const title = text(formData, "title", 160);
  if (!title) return { error: "Skriv inn en tittel." };
  const body = await cleanArticleHtml(String(formData.get("body") ?? "").slice(0, 200_000));
  const image = text(formData, "image", 500);
  if (image && !image.startsWith("https://")) return { error: "Bildet må være en https-adresse." };

  const published = formData.get("published") === "on";
  const dateInput = text(formData, "publishedAt", 10);
  const publishedAt = dateInput ? parseDate(dateInput) : published ? new Date() : null;
  if (dateInput && !publishedAt) return { error: "Ugyldig dato." };
  if (published && !body) return { error: "Artikkelen har ingen tekst ennå." };

  const values = {
    title,
    excerpt: text(formData, "excerpt", 400),
    body,
    image,
    author: text(formData, "author", 80),
    published,
    publishedAt,
    seoTitle: text(formData, "seoTitle", 70),
    seoDescription: text(formData, "seoDescription", 170),
    updatedAt: new Date(),
  };

  let slug: string;
  if (id) {
    const [existing] = await db.select().from(schema.articles).where(eq(schema.articles.id, id));
    if (!existing) return { error: "Fant ikke artikkelen." };
    // The address can change until the article has been published; after that it stays, so
    // links and Google keep working
    const wanted = slugify(text(formData, "slug", 120));
    slug = existing.published || !wanted || wanted === existing.slug ? existing.slug : await uniqueSlug(wanted, id);
    await db.update(schema.articles).set({ ...values, slug }).where(eq(schema.articles.id, id));
    if (slug !== existing.slug) await revalidateSitePath(`/blogg/${existing.slug}`);
  } else {
    slug = await uniqueSlug(slugify(text(formData, "slug", 120) || title));
    await db.insert(schema.articles).values({ ...values, slug });
  }

  await refresh(slug);
  redirect("/admin/blogg?lagret=1");
}

export async function deleteArticle(formData: FormData): Promise<void> {
  await requireAdmin("/admin/blogg");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return;
  const [deleted] = await getDb().delete(schema.articles).where(eq(schema.articles.id, id)).returning({ slug: schema.articles.slug });
  await refresh(deleted?.slug);
  redirect("/admin/blogg");
}
