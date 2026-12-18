import Link from "@/components/admin/Link";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle2, Trash2 } from "lucide-react";
import { requireAdminPage } from "@/lib/auth/admin";
import { dailyLimit, getNewsletter, newsletterAudience, renderNewsletter } from "@/lib/newsletter";
import NewsletterForm from "../NewsletterForm";
import SendPanel from "../SendPanel";
import { deleteNewsletter } from "../actions";

export const metadata = { title: "Nyhetsbrev" };
export const dynamic = "force-dynamic";

const dateFormat = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Oslo" });

export default async function NewsletterPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ lagret?: string }> }) {
  const admin = await requireAdminPage();
  const [{ id }, { lagret }] = await Promise.all([params, searchParams]);
  const n = Number.isInteger(Number(id)) ? await getNewsletter(Number(id)) : null;
  if (!n) notFound();
  const draft = n.status === "draft";
  const audience = draft ? (await newsletterAudience()).length : n.total;
  const preview = await renderNewsletter(n, admin.email);

  return (
    <div className="mx-auto max-w-5xl">
      <Link href="/admin/nyhetsbrev" className="mb-4 inline-flex items-center gap-1.5 text-sm text-foreground/70 hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Nyhetsbrev
      </Link>
      <h1 className="text-3xl md:text-4xl mb-6">{n.subject || "Uten emne"}</h1>

      {lagret && (
        <p role="status" className="mb-4 flex items-center gap-2 rounded-xl bg-ok-soft px-4 py-3 text-sm text-ok">
          <CheckCircle2 className="h-4 w-4" aria-hidden /> Lagret. Se forhåndsvisningen, send en test til deg selv, og send når det ser riktig ut.
        </p>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_minmax(0,36rem)]">
        <div className="space-y-5">
          {draft ? (
            <>
              <SendPanel id={n.id} audience={audience} perDay={(await dailyLimit())} adminEmail={admin.email} />
              <NewsletterForm
                initial={{ id: n.id, subject: n.subject, preheader: n.preheader, image: n.image, body: n.body, buttonLabel: n.buttonLabel, buttonUrl: n.buttonUrl }}
              />
              <form action={deleteNewsletter}>
                <input type="hidden" name="id" value={n.id} />
                <button type="submit" className="inline-flex items-center gap-1.5 text-sm text-danger hover:underline underline-offset-4">
                  <Trash2 className="h-4 w-4" aria-hidden /> Slett utkastet
                </button>
              </form>
            </>
          ) : (
            <section className="glass-kort rounded-[22px] p-5 text-sm md:p-6">
              <h2 className="font-medium">{n.status === "sent" ? "Sendt" : "Sendes"}</h2>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-secondary">
                <div className="h-full rounded-full bg-primary" style={{ width: `${n.total ? Math.round((n.sent / n.total) * 100) : 0}%` }} />
              </div>
              <p className="mt-2 text-foreground/75">
                {n.sent} av {n.total} har fått nyhetsbrevet.
                {n.status === "sending" && ` Neste pulje sendes i morgen tidlig (opptil ${(await dailyLimit())} om dagen).`}
              </p>
              <p className="mt-1 text-xs text-foreground/60">
                {n.startedAt && `Startet ${dateFormat.format(n.startedAt)}`}
                {n.finishedAt && ` · ferdig ${dateFormat.format(n.finishedAt)}`}
              </p>
            </section>
          )}
        </div>

        <section aria-label="Forhåndsvisning" className="lg:sticky lg:top-6">
          <p className="mb-2 text-sm font-medium">Slik ser den ut i innboksen</p>
          <div className="glass-kort rounded-[22px] overflow-hidden">
            <div className="border-b px-4 py-3 text-sm">
              <p className="truncate font-medium">{preview.subject}</p>
              <p className="truncate text-foreground/60">{n.preheader || " "}</p>
            </div>
            <iframe title="Forhåndsvisning av nyhetsbrevet" srcDoc={preview.html} sandbox="" className="h-[44rem] w-full bg-white" />
          </div>
        </section>
      </div>
    </div>
  );
}
