"use server";

import { redirect } from "next/navigation";
import { and, eq, ne, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdmin } from "@/lib/auth/admin";
import { cleanArticleHtml } from "@/lib/article-html";
import { PAGES_TAG, RESERVED_SLUGS } from "../../api/pages";
import { ownTextFor } from "../../shared/own-texts";
import { slugify } from "@/lib/utils";
import { revalidateSitePath, updateTenantTag } from "@/lib/tenant/cache";

export interface PageFormState {
  error?: string;
}

const text = (formData: FormData, key: string, max: number) => String(formData.get(key) ?? "").trim().slice(0, max);
const isImage = (url: string) => url.startsWith("https://");

async function refresh(slug?: string) {
  await updateTenantTag(PAGES_TAG);
  // The footer links to pages, so every page of the shop changes
  await revalidateSitePath("/", "layout");
  if (slug) await revalidateSitePath(`/${slug}`);
  await revalidateSitePath("/sitemap.xml");
  await revalidateSitePath("/admin/sider");
}

export async function savePage(_prev: PageFormState, formData: FormData): Promise<PageFormState> {
  await requireAdmin("/admin/sider");
  const db = getDb();
  const id = Number(formData.get("id")) || null;
  const title = text(formData, "title", 120);
  if (!title) return { error: "Skriv inn en tittel." };
  // The business's own terms or privacy policy keeps its address, and is linked from the footer already
  const own = ownTextFor(text(formData, "ownText", 80));
  const slug = own?.slug ?? slugify(text(formData, "slug", 80) || title);
  if (!slug) return { error: "Adressen kan ikke være tom." };
  if (!own && RESERVED_SLUGS.has(slug)) return { error: `Adressen «${slug}» brukes allerede av nettsiden. Velg en annen.` };
  const [clash] = await db
    .select({ id: schema.pages.id })
    .from(schema.pages)
    .where(id ? and(eq(schema.pages.slug, slug), ne(schema.pages.id, id)) : eq(schema.pages.slug, slug));
  if (clash) return { error: `Det finnes allerede en side med adressen «${slug}».` };

  const image = text(formData, "image", 500);
  const gallery = formData.getAll("gallery").map(String).filter(isImage).slice(0, 24);
  if (image && !isImage(image)) return { error: "Bildet må være en https-adresse." };
  const body = await cleanArticleHtml(String(formData.get("body") ?? "").slice(0, 200_000));
  const published = formData.get("published") === "on";
  if (published && !body && !text(formData, "intro", 1)) return { error: "Siden har ingen tekst ennå." };

  const values = {
    title,
    slug,
    intro: text(formData, "intro", 400),
    image,
    gallery,
    body,
    published,
    inFooter: !own && formData.get("inFooter") === "on",
    showContact: !own && formData.get("showContact") === "on",
    updatedAt: new Date(),
  };
  let oldSlug: string | undefined;
  if (id) {
    const [existing] = await db.select({ slug: schema.pages.slug }).from(schema.pages).where(eq(schema.pages.id, id));
    if (!existing) return { error: "Fant ikke siden." };
    if (existing.slug !== slug && (own || ownTextFor(existing.slug))) return { error: "Adressen til denne siden kan ikke endres." };
    oldSlug = existing.slug;
    await db.update(schema.pages).set(values).where(eq(schema.pages.id, id));
  } else {
    const [{ last }] = await db.select({ last: sql<number>`coalesce(max(${schema.pages.position}), 0)::int` }).from(schema.pages);
    await db.insert(schema.pages).values({ ...values, position: last + 1 });
  }
  await refresh(slug);
  if (oldSlug && oldSlug !== slug) await revalidateSitePath(`/${oldSlug}`);
  redirect("/admin/sider?lagret=1");
}

export async function deletePage(formData: FormData) {
  await requireAdmin("/admin/sider");
  const id = Number(formData.get("id"));
  const [deleted] = await getDb().delete(schema.pages).where(eq(schema.pages.id, id)).returning({ slug: schema.pages.slug });
  await refresh(deleted?.slug);
  redirect("/admin/sider");
}
