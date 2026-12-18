import { workingCopy } from "@/lib/tenant/drafts";
import Link from "@/components/admin/Link";
import { PageAction, PageHeader, StatusBadge } from "@/components/admin/page-kit";
import { ArrowRight, FileText, Plus } from "lucide-react";
import { requireAdminPage } from "@/lib/auth/admin";
import { listPagesForAdmin } from "../../api/pages";
import { OWN_TEXTS, ownTextFor } from "../../shared/own-texts";
import { isPathEnabled } from "@/lib/tenant/modules";
import { getTenant } from "@/lib/tenant/context";
import { loadTenantById } from "@/lib/tenant/registry";
import { PAGE_TEMPLATES } from "@/lib/tenant/site-design";
import { siteConstants } from "@/lib/tenant/site-constants";

export const metadata = { title: "Mine sider" };

const EDITOR = "/admin/nettside/rediger";

/**
 * Admin → Nettside → Mine sider (Ryan 2026-11-22). A business that signed up itself makes its pages in
 * the website builder, from a template (content.pages): they are listed here, with whether they have
 * changes that are not published, and open in the builder. The text pages from before (the pages table)
 * are listed under them, edited here as before.
 */
export default async function PagesAdmin({ searchParams }: { searchParams: Promise<{ lagret?: string }> }) {
  const host = (await siteConstants()).SITE_HOST.replace(/^www\./, "");
  const admin = await requireAdminPage();
  const [all, { lagret }, tenant] = await Promise.all([listPagesForAdmin(), searchParams, getTenant()]);
  const old = all.filter((p) => !ownTextFor(p.slug));
  const selfServe = tenant.createdVia === "registrering";
  // Fresh: the draft is saved often from the builder
  const settings = selfServe ? ((await loadTenantById(tenant.id))?.settings ?? tenant.settings) : tenant.settings;
  const published = settings.content?.pages ?? [];
  // What this person is working on in the builder (drafts.ts), or an old draft from before
  const draft = (selfServe ? (await workingCopy(tenant.id, admin.id).catch(() => null))?.data : undefined)?.content.pages ?? settings.siteDraft?.content.pages;
  const pages = draft ?? published;
  const label = (template?: string) => PAGE_TEMPLATES.find((t) => t.id === template)?.label;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Mine sider"
        summary={selfServe ? <>Sidene dere har laget selv, i tillegg til forsiden. Lag en ny fra en mal, og bygg den med seksjoner.</> : <>Egne sider med tekst og bilder, for eksempel om jobb eller rom til leie.</>}
        actions={
          <PageAction href={selfServe ? `${EDITOR}?ny=1` : "/admin/sider/ny"} primary>
            <Plus className="h-4 w-4" aria-hidden /> Ny side
          </PageAction>
        }
      />
      {lagret && <p className="mb-4 rounded-xl bg-ok-soft px-4 py-3 text-sm text-ok">Lagret.</p>}

      {selfServe && (
        <section aria-label="Sider i nettsidebyggeren" className="mb-8">
          {pages.length === 0 ? (
            <div className="rounded-2xl border border-dashed bg-card px-6 py-10 text-center">
              <FileText className="mx-auto h-8 w-8 text-foreground/40" aria-hidden />
              <p className="mt-3 font-medium">Ingen egne sider ennå</p>
              <p className="mx-auto mt-1 max-w-md text-sm text-foreground/65">Begynn med en mal: {PAGE_TEMPLATES.map((t) => t.label.toLowerCase()).join(", ")}.</p>
              <Link href={`${EDITOR}?ny=1`} className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
                <Plus className="h-4 w-4" aria-hidden /> Lag den første siden
              </Link>
            </div>
          ) : (
            <ul className="glass-kort rounded-[22px] divide-y">
              {pages.map((p) => {
                const live = published.some((x) => x.id === p.id);
                const changed = draft && JSON.stringify(published.find((x) => x.id === p.id)) !== JSON.stringify(p);
                return (
                  <li key={p.id}>
                    <Link href={`${EDITOR}?side=${encodeURIComponent(p.slug)}`} className="group flex items-center justify-between gap-4 px-5 py-4 hover:bg-secondary/50">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{p.title}</span>
                        <span className="block truncate text-xs text-foreground/60">
                          {host}/{p.slug}
                          {label(p.template) && ` · ${label(p.template)}`}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2 text-xs">
                        {!live ? <StatusBadge tone="neutral">Ikke publisert</StatusBadge> : changed ? <StatusBadge tone="warn">Endringer ikke publisert</StatusBadge> : <StatusBadge tone="ok">Publisert</StatusBadge>}
                        <ArrowRight className="h-4 w-4 text-foreground/40 group-hover:text-foreground" aria-hidden />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {(!selfServe || old.length > 0) && (
        <section aria-label="Tekstsider">
          {selfServe && <h2 className="mb-3 text-xl">Tekstsider</h2>}
          <ul className="glass-kort rounded-[22px] divide-y">
            {old.length === 0 && <li className="px-5 py-6 text-sm text-foreground/60">Ingen sider ennå.</li>}
            {old.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-4 px-5 py-4">
                <Link href={`/admin/sider/${p.id}`} className="min-w-0">
                  <span className="block truncate font-medium hover:underline">{p.title}</span>
                  <span className="block truncate text-xs text-foreground/60">
                    {host}/{p.slug}
                  </span>
                </Link>
                <span className="flex shrink-0 gap-2 text-xs">
                  {p.inFooter && p.published && <StatusBadge tone="neutral">I footeren</StatusBadge>}
                  <StatusBadge tone={p.published ? "ok" : "neutral"}>{p.published ? "Publisert" : "Utkast"}</StatusBadge>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label="Vilkår og personvern" className="mt-8">
        <h2 className="text-xl">Vilkår og personvern</h2>
        <p className="mb-3 mt-1 max-w-2xl text-sm text-foreground/65">
          Nettsiden har en standardtekst som følger funksjonene dere har slått på. Skriver dere en egen tekst, må dere holde den oppdatert selv.
        </p>
        <ul className="glass-kort rounded-[22px] divide-y">
          {OWN_TEXTS.filter((t) => isPathEnabled(`/${t.slug}`, tenant.modules)).map((t) => {
            const own = all.find((p) => p.slug === t.slug);
            return (
              <li key={t.slug} className="flex items-center justify-between gap-4 px-5 py-4">
                <Link href={own ? `/admin/sider/${own.id}` : `/admin/sider/ny?tekst=${t.slug}`} className="min-w-0">
                  <span className="block truncate font-medium hover:underline">{own?.title ?? t.title}</span>
                  <span className="block truncate text-xs text-foreground/60">
                    {host}/{t.slug}
                    {!own && " · Skriv egen tekst"}
                  </span>
                </Link>
                <StatusBadge tone={own?.published ? "ok" : "neutral"}>{own ? (own.published ? "Egen tekst" : "Utkast, standardteksten vises") : "Standardtekst"}</StatusBadge>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
