import Image from "next/image";
import { PageAction, PageHeader } from "@/components/admin/page-kit";
import Link from "@/components/admin/Link";
import { CheckCircle2, FileText, Plus } from "lucide-react";
import { requireAdminPage } from "@/lib/auth/admin";
import { listArticlesForAdmin, type ArticleRow } from "../../api/articles";
import { cn } from "@/lib/utils";
import { siteConstants } from "@/lib/tenant/site-constants";

export const metadata = { title: "Blogg" };

const dateFormat = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Oslo" });

function status(a: ArticleRow, now: Date): { label: string; tone: string } {
  if (!a.published) return { label: "Utkast", tone: "bg-secondary text-foreground/70" };
  if (a.publishedAt && a.publishedAt > now) return { label: "Planlagt", tone: "bg-info-soft text-info" };
  return { label: "Publisert", tone: "bg-ok-soft text-ok" };
}

export default async function AdminArticlesPage({ searchParams }: { searchParams: Promise<{ lagret?: string }> }) {
  await requireAdminPage();
  const [{ lagret }, articles] = await Promise.all([searchParams, listArticlesForAdmin()]);
  const now = new Date();

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Blogg"
        summary={<>Innleggene på {(await siteConstants()).SITE_HOST.replace(/^www\./, "")}/blogg. Gode artikler gir mer trafikk fra Google.</>}
        actions={
          <PageAction href="/admin/blogg/ny" primary>
            <Plus className="h-4 w-4" aria-hidden /> Ny artikkel
          </PageAction>
        }
      />

      {lagret && (
        <p role="status" className="mb-4 flex items-center gap-2 rounded-xl bg-ok-soft px-4 py-3 text-sm text-ok">
          <CheckCircle2 className="h-4 w-4" aria-hidden /> Artikkelen er lagret.
        </p>
      )}

      {articles.length > 0 && (
        <ul className="glass-kort rounded-[22px] divide-y overflow-hidden">
          {articles.map((a) => {
            const s = status(a, now);
            return (
              <li key={a.id}>
                <Link href={`/admin/blogg/${a.id}`} className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-secondary/50">
                  <span className="relative h-14 w-20 shrink-0 overflow-hidden rounded-lg border bg-secondary">
                    {a.image ? (
                      <Image src={a.image} alt="" width={80} height={56} className="h-full w-full object-cover" />
                    ) : (
                      <FileText className="m-auto h-full w-5 text-foreground/30" aria-hidden />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{a.title}</span>
                    <span className="block text-xs text-foreground/60">
                      {[a.publishedAt ? dateFormat.format(a.publishedAt) : "Ikke publisert", a.author].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-xs", s.tone)}>{s.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {articles.length === 0 && (
        <p className="rounded-2xl border border-dashed bg-card p-6 text-sm text-foreground/70">Ingen artikler ennå.</p>
      )}
    </div>
  );
}
