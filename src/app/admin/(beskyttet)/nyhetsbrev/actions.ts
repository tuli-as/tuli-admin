"use server";

import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdmin } from "@/lib/auth/admin";
import { cleanArticleHtml } from "@/lib/article-html";
import { isEmailConfigured, sendEmail } from "@/lib/email/send";
import { getNewsletter, renderNewsletter, sendNextBatch, startNewsletter } from "@/lib/newsletter";
import { revalidateSitePath } from "@/lib/tenant/cache";
import { afterForTenant } from "@/lib/tenant/context";
import { goLiveUrl } from "@/lib/live/gate";

export interface NewsletterFormState {
  error?: string;
  message?: string;
}

const text = (formData: FormData, key: string, max: number) => String(formData.get(key) ?? "").trim().slice(0, max);

/** Saves a draft (sent newsletters cannot be changed) */
export async function saveNewsletter(_prev: NewsletterFormState, formData: FormData): Promise<NewsletterFormState> {
  const admin = await requireAdmin("/admin/nyhetsbrev");
  const db = getDb();
  const id = Number(formData.get("id")) || null;
  const subject = text(formData, "subject", 150);
  if (!subject) return { error: "Skriv inn en emnelinje." };
  const image = text(formData, "image", 500);
  if (image && !image.startsWith("https://")) return { error: "Bildet må være en https-adresse." };
  const buttonUrl = text(formData, "buttonUrl", 500);
  if (buttonUrl && !/^(https:\/\/|\/)/.test(buttonUrl)) return { error: "Knappens lenke må starte med / eller https://" };

  const values = {
    subject,
    preheader: text(formData, "preheader", 150),
    image,
    body: await cleanArticleHtml(String(formData.get("body") ?? "").slice(0, 100_000)),
    buttonLabel: text(formData, "buttonLabel", 40),
    buttonUrl,
    updatedAt: new Date(),
  };

  let savedId = id;
  if (id) {
    const updated = await db
      .update(schema.newsletters)
      .set(values)
      .where(and(eq(schema.newsletters.id, id), eq(schema.newsletters.status, "draft")))
      .returning({ id: schema.newsletters.id });
    if (!updated.length) return { error: "Nyhetsbrevet er allerede sendt og kan ikke endres." };
  } else {
    const [row] = await db.insert(schema.newsletters).values({ ...values, createdBy: admin.email }).returning({ id: schema.newsletters.id });
    savedId = row.id;
  }
  await revalidateSitePath("/admin/nyhetsbrev");
  redirect(`/admin/nyhetsbrev/${savedId}?lagret=1`);
}

/** The newsletter to the admin's own e-mail, to see it in a real inbox */
export async function sendTestNewsletter(_prev: NewsletterFormState, formData: FormData): Promise<NewsletterFormState> {
  const admin = await requireAdmin("/admin/nyhetsbrev");
  if (!(await isEmailConfigured())) return { error: "E-post er ikke satt opp ennå. Ta kontakt med Tuli." };
  const n = await getNewsletter(Number(formData.get("id")));
  if (!n) return { error: "Fant ikke nyhetsbrevet." };
  const email = await renderNewsletter(n, admin.email);
  const ok = await sendEmail({ ...email, subject: `[Test] ${email.subject}` });
  return ok ? { message: `Test sendt til ${admin.email}.` } : { error: "Kunne ikke sende testen. Prøv igjen om litt." };
}

/** Sends to the whole club: the first batch now, the rest by the daily job */
export async function sendNewsletter(_prev: NewsletterFormState, formData: FormData): Promise<NewsletterFormState> {
  await requireAdmin("/admin/nyhetsbrev");
  // Sending to the business's own customers is going live (src/lib/live)
  const needsLive = await goLiveUrl("nyhetsbrev");
  if (needsLive) redirect(needsLive);
  if (!(await isEmailConfigured())) return { error: "E-post er ikke satt opp ennå. Ta kontakt med Tuli." };
  const id = Number(formData.get("id"));
  const n = await getNewsletter(id);
  if (!n || n.status !== "draft") return { error: "Nyhetsbrevet er allerede sendt." };
  if (!n.body.trim()) return { error: "Nyhetsbrevet har ingen tekst ennå." };
  const count = await startNewsletter(id);
  if (!count) return { error: "Ingen har meldt seg på nyhetsbrevet ennå." };
  await afterForTenant(() => sendNextBatch());
  await revalidateSitePath("/admin/nyhetsbrev");
  await revalidateSitePath(`/admin/nyhetsbrev/${id}`);
  return { message: `Sendes til ${count} medlemmer.` };
}

export async function deleteNewsletter(formData: FormData): Promise<void> {
  await requireAdmin("/admin/nyhetsbrev");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return;
  await getDb().delete(schema.newsletters).where(and(eq(schema.newsletters.id, id), eq(schema.newsletters.status, "draft")));
  await revalidateSitePath("/admin/nyhetsbrev");
  redirect("/admin/nyhetsbrev");
}
