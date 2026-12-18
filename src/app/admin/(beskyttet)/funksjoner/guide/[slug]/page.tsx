import Link from "@/components/admin/Link";
import { notFound } from "next/navigation";
import { ArrowRight, Check, ExternalLink, Lightbulb } from "lucide-react";
import ProgressRing from "@/components/admin/ProgressRing";
import { getAdminAccess, requireAdminPage } from "@/lib/auth/admin";
import { hasSelfServeAdmin } from "@/lib/tenant/admin-mode";
import { getTenant, tenantSecret } from "@/lib/tenant/context";
import { wordsFor } from "@/lib/tenant/words";
import { cn } from "@/lib/utils";
import SiteSwitch from "../../../nettside/SiteSwitch";
import Checklist from "../../Checklist";
import { namedFn, Tile } from "../../functions-meta";
import { GUIDE_INDUSTRIES, guideBySlug, tuliUrl } from "../../guide-catalog";
import { guideFor } from "../../guides";
import { isReady, readyItems } from "../../readiness";
import { readiness } from "../../readiness-data";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const guide = guideBySlug((await params).slug);
  return { title: guide?.title ?? "Guide" };
}
export const dynamic = "force-dynamic";

/**
 * Oversikt → a guide (Ryan 2026-11-29): one part per function it uses, each with a switch, what must be in
 * place before the customers can use it (counted from the business's own data), the steps with links to
 * where they are done, and what the customers see. Beside it how far the business has come. The longer
 * version is on tuli.no once it is published there (guide-catalog.ts).
 */
export default async function GuidePage({ params }: { params: Promise<{ slug: string }> }) {
  await requireAdminPage();
  const guide = guideBySlug((await params).slug);
  if (!guide) notFound();
  const tenant = await getTenant();
  // The switches only for a role that may switch functions (Innstillinger, roles.ts)
  const self = hasSelfServeAdmin(tenant) && Boolean((await getAdminAccess())?.areas.includes("innstillinger"));
  const m = tenant.modules;
  const services = wordsFor(tenant.settings).Services;
  const payment = Boolean(tenant.settings.stripeConnect?.active || (await tenantSecret("STRIPE_SECRET_KEY")));
  const has = await readiness(tenant, payment);
  const tuli = tuliUrl(guide.slug);
  const who = guide.who ?? (guide.industries.length ? GUIDE_INDUSTRIES.filter((b) => guide.industries.includes(b.id as never)).map((b) => b.label).join(", ") : "For alle");

  const parts = guide.modules.map((id) => {
    const items = readyItems(id, has, m, services);
    return { id, f: namedFn(id, services), on: Boolean(m[id]), items, ready: Boolean(m[id]) && isReady(items), how: guideFor(id, services) };
  });
  const done = parts.filter((p) => p.ready).length;

  return (
    <div className="mx-auto max-w-6xl">
      <Link href="/admin/funksjoner" className="mb-2 inline-flex text-sm text-muted-foreground hover:text-foreground">
        ← Oversikt
      </Link>
      <header className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-primary">Guide · {who}</p>
        <h1 className="mt-1 text-3xl md:text-[40px] md:leading-[1.05]">{guide.title}</h1>
        <p className="mt-2 max-w-3xl text-foreground/75">{guide.intro}</p>
        {tuli && (
          <a href={tuli} target="_blank" rel="noopener" className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline">
            Les hele guiden på tuli.no <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </a>
        )}
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <ol className="space-y-4">
          {parts.map((p, i) => (
            <li key={p.id} id={p.id} className="glass-kort scroll-mt-6 rounded-[22px] p-5">
              <div className="flex items-start gap-3">
                <Tile icon={p.f.icon} tone={p.f.tone} dim={!p.on} />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-muted-foreground">Steg {i + 1}</p>
                  <h2 className="text-lg">{p.f.title}</h2>
                  <p className="mt-0.5 text-sm text-foreground/70">{p.f.text}</p>
                </div>
                {self && <SiteSwitch id={p.id} label={p.f.label} initial={p.on} locked={p.id === "treatments" && m.booking ? `${services} følger med timebestilling.` : undefined} />}
              </div>

              <div className="mt-4 space-y-4 pl-[52px]">
                {p.on && p.items.length > 0 && <Checklist items={p.items} on />}

                <div>
                  <h3 className="text-sm font-semibold">Slik kommer dere i gang</h3>
                  <ol className="mt-2 space-y-1.5 text-sm">
                    {p.how.steps.map((s, n) => (
                      <li key={s.text} className="flex gap-2.5">
                        <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-secondary text-[11px] font-semibold text-foreground/70">{n + 1}</span>
                        <span className="min-w-0">
                          {s.text}
                          {s.href && (
                            <>
                              {" "}
                              <Link href={s.href} className="font-medium text-primary underline-offset-4 hover:underline">
                                Gå dit →
                              </Link>
                            </>
                          )}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="rounded-2xl bg-white/50 px-4 py-3 text-sm">
                  <p className="font-semibold">Slik ser kundene det</p>
                  <p className="mt-0.5 text-foreground/75">{p.how.customers}</p>
                </div>

                {p.how.tips && p.how.tips.length > 0 && (
                  <ul className="space-y-1 text-sm text-foreground/70">
                    {p.how.tips.map((t) => (
                      <li key={t} className="flex gap-2">
                        <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[#b0861a]" aria-hidden /> {t}
                      </li>
                    ))}
                  </ul>
                )}

                {p.on && (
                  <Link href={p.f.open.href} className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-sm font-medium text-primary-foreground">
                    {p.f.open.label} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ol>

        <aside className="space-y-4 lg:sticky lg:top-4" aria-label="Hvor langt dere har kommet">
          <section className="glass-kort rounded-[22px] p-5">
            <div className="flex items-center gap-3">
              <ProgressRing done={done} of={parts.length} label="Funksjonene som er klare" id="fremdrift-guide" />
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-primary">Klart for kundene</p>
                <p className="text-lg font-semibold">
                  {done} av {parts.length}
                </p>
              </div>
            </div>
            <ul className="mt-3 space-y-1">
              {parts.map((p) => (
                <li key={p.id}>
                  <a href={`#${p.id}`} className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 text-sm transition-colors hover:bg-white/70">
                    {p.ready ? <Check className="h-4 w-4 shrink-0 text-ok" aria-label="Klar" /> : <span className={cn("mx-1 h-2 w-2 shrink-0 rounded-full", p.on ? "bg-warn" : "border border-foreground/35")} aria-label={p.on ? "På, ikke klar" : "Av"} />}
                    <span className={cn("flex-1", p.ready && "text-foreground/60")}>{p.f.label}</span>
                    <span className="text-xs text-muted-foreground">{p.ready ? "Klar" : p.on ? "På" : "Av"}</span>
                  </a>
                </li>
              ))}
            </ul>
            {!self && <p className="mt-3 text-xs text-muted-foreground">{hasSelfServeAdmin(tenant) ? "Rollen din kan ikke slå funksjoner av og på. Spør eieren." : `Funksjonene for ${tenant.name} er satt opp av Tuli. Ta kontakt med Tuli for å slå noe av eller på.`}</p>}
          </section>
          <Link href="/admin/funksjoner#guider" className="glass-kort hjem-kort block rounded-[22px] p-4 text-sm">
            <span className="font-medium">Flere guider</span>
            <span className="mt-0.5 block text-foreground/65">For andre bransjer og det dere vil få til.</span>
          </Link>
        </aside>
      </div>
    </div>
  );
}
