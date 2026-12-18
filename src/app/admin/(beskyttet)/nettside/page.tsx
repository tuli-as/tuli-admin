import Link from "@/components/admin/Link";
import {
  ArrowRight,
  Building2,
  Check,
  CloudUpload,
  ExternalLink,
  FileClock,
  FileText,
  Menu,
  Palette,
  Plus,
  Settings2,
  ShoppingBag,
  ToggleRight,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { PageAction, PageHeader } from "@/components/admin/page-kit";
import ProgressRing from "@/components/admin/ProgressRing";
import { requireAdminPage } from "@/lib/auth/admin";
import { listAdminAccess } from "@/lib/admin/access";
import { getTenant } from "@/lib/tenant/context";
import { listDrafts } from "@/lib/tenant/drafts";
import { listSiteEvents, listWorkers, type SiteEventKind } from "@/lib/tenant/site-events";
import { cn } from "@/lib/utils";
import { siteEditor } from "@/lib/tenant/admin-mode";
import { isLive } from "@/lib/live/rules";
import ActionForm from "@/components/admin/ActionForm";
import { publishAction } from "./actions";

export const metadata = { title: "Nettside" };
export const dynamic = "force-dynamic";

const EDIT = "/admin/nettside/rediger";
const SETTINGS = "/admin/nettside/innstillinger";

const relative = new Intl.RelativeTimeFormat("nb-NO", { numeric: "auto" });
/** «for 5 minutter siden», «i går» */
function ago(iso: string): string {
  const s = (new Date(iso).getTime() - Date.now()) / 1000;
  const steps: [number, Intl.RelativeTimeFormatUnit][] = [
    [60, "second"],
    [3600, "minute"],
    [86400, "hour"],
    [604800, "day"],
    [2629800, "week"],
    [31557600, "month"],
  ];
  if (Math.abs(s) < 45) return "nå nettopp";
  for (const [limit, unit] of steps) {
    if (Math.abs(s) < limit) {
      const size = unit === "second" ? 1 : unit === "minute" ? 60 : unit === "hour" ? 3600 : unit === "day" ? 86400 : unit === "week" ? 604800 : 2629800;
      return relative.format(Math.round(s / size), unit);
    }
  }
  return relative.format(Math.round(s / 31557600), "year");
}

const EVENT_ICONS: Record<SiteEventKind, typeof FileText> = {
  publisert: CloudUpload,
  "tatt-ned": CloudUpload,
  "utkast-laget": FileClock,
  "utkast-lagret": FileClock,
  "utkast-slettet": Trash2,
  bedriften: Building2,
  butikk: ShoppingBag,
  side: FileText,
  funksjon: ToggleRight,
};

const initials = (name: string) =>
  name
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

/**
 * Admin → Nettside (Ryan 2026-11-29): the website's workspace, a little like a team's dev environment.
 *
 * - The builder first: the website as it looks now, and «Åpne redigereren».
 * - Whether it is published, the three steps that make it ready, and the publish button.
 * - The drafts the team keeps, who works on the website now (their working copies in the builder), and
 *   what has changed lately and by whom (site-events.ts).
 * - The team, with an invitation for a developer or a designer.
 *
 * The pages and functions, each on or off, are under Innstillinger (innstillinger/page.tsx).
 */
export default async function SitePage() {
  const admin = await requireAdminPage();
  const tenant = await getTenant();
  const s = tenant.settings;
  const editor = siteEditor(tenant);
  if (editor !== "standard") {
    return (
      <div className="mx-auto max-w-3xl">
        <h1 className="text-3xl md:text-4xl">Nettside</h1>
        <p className="mt-3 text-foreground/70">Nettsiden til {tenant.name} er laget av Tuli. Ta kontakt med Tuli for å endre den.</p>
      </div>
    );
  }
  const m = tenant.modules;
  const c = s.content ?? {};
  const [drafts, workers, events, people] = await Promise.all([
    listDrafts(tenant.id).catch(() => []),
    listWorkers(tenant.id),
    listSiteEvents(tenant.id, 8),
    listAdminAccess().catch(() => []),
  ]);
  const host = s.siteUrl.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const live = tenant.sitePublished;
  const businessLive = isLive(tenant);
  const lastPublished = events.find((e) => e.kind === "publisert");
  const draftName = (id: string | null) => (id ? drafts.find((d) => d.id === id)?.name : undefined);

  // Ready to publish: the business's details (Bedriften min) and Forsiden are what a visitor needs
  const steps = [
    { id: "bedriften", title: "Bedriften min", done: Boolean(s.phone && s.address), href: "/admin/bedriften", needed: true },
    { id: "utseende", title: "Utseende", done: Boolean(s.brand?.themeColor), href: `${EDIT}#utseende` },
    { id: "forsiden", title: "Forsiden", done: Boolean(c.hero?.title), href: EDIT, needed: true },
  ];
  const doneCount = steps.filter((x) => x.done).length;
  const next = steps.find((x) => x.needed && !x.done) ?? steps.find((x) => !x.done);
  const missing = steps.filter((x) => x.needed && !x.done);
  const ready = missing.length === 0;

  const card = "glass-kort rounded-[22px] p-5";
  const heading = "flex items-center gap-2 text-base";

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Nettside"
        summary={
          <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className={cn("glass-pille inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium", live ? "text-ok" : "text-warn")}>
              <span className={cn("h-1.5 w-1.5 rounded-full", live ? "bg-ok" : "bg-warn")} aria-hidden />
              {live ? "Live" : "Ikke publisert"}
            </span>
            <span className="break-all">{host}</span>
          </span>
        }
        actions={
          <>
            <PageAction href={SETTINGS}>
              <Settings2 className="h-4 w-4" aria-hidden /> Innstillinger
            </PageAction>
            {/* The way into the builder, in the signature yellow (Ryan 2026-11-29) */}
            <PageAction href={EDIT} tone="yellow">
              Åpne redigereren <ArrowRight className="h-4 w-4" aria-hidden />
            </PageAction>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        {/* The builder: the website as it is now, with the way in */}
        <section aria-labelledby="redigereren" className={cn(card, "flex flex-col p-3 md:p-3")}>
          <Link href={EDIT} className="group relative block overflow-hidden rounded-2xl border border-foreground/10 bg-white" aria-label="Åpne redigereren">
            <span className="flex items-center gap-2 border-b border-foreground/10 bg-secondary/60 px-3 py-2" aria-hidden>
              <span className="flex gap-1">
                <span className="h-2 w-2 rounded-full bg-foreground/15" />
                <span className="h-2 w-2 rounded-full bg-foreground/15" />
                <span className="h-2 w-2 rounded-full bg-foreground/15" />
              </span>
              <span className="mx-auto truncate rounded-full bg-white/80 px-3 py-0.5 font-mono text-[11px] text-muted-foreground">{host}</span>
            </span>
            {/* The website at a quarter of its size: what visitors see, or the preview before it is out */}
            <span className="relative block aspect-[16/9] overflow-hidden">
              <iframe
                src={live ? "/" : "/api/forhandsvisning"}
                title="Nettsiden"
                tabIndex={-1}
                aria-hidden
                loading="lazy"
                className="pointer-events-none absolute left-0 top-0 h-[400%] w-[400%] origin-top-left scale-25 border-0"
              />
              <span className="absolute inset-0 grid place-items-center bg-black/0 transition-colors group-hover:bg-black/25">
                <span className="inline-flex translate-y-1 items-center gap-1.5 rounded-full bg-[#FFEC9E] px-4 py-2 text-sm font-medium text-[#3d3200] opacity-0 shadow-lg transition group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:opacity-100">
                  Åpne redigereren <ArrowRight className="h-4 w-4" aria-hidden />
                </span>
              </span>
            </span>
          </Link>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-2 pt-3 pb-1">
            <h2 id="redigereren" className="sr-only">
              Redigereren
            </h2>
            {/* The text keeps at least 18rem and takes its own line when the buttons need the room (Ryan 2026-11-30) */}
            <p className="min-w-0 flex-[1_1_18rem] text-sm text-foreground/70">
              {lastPublished ? `Sist publisert ${ago(lastPublished.at)} av ${lastPublished.by || "noen i teamet"}.` : "Skriv rett i siden, bytt bilder og flytt seksjoner. Ingenting vises før dere publiserer."}
            </p>
            <div className="flex max-w-full flex-wrap gap-1.5">
              {[
                { href: `${EDIT}#utseende`, icon: Palette, label: "Stil" },
                { href: `${EDIT}?panel=header`, icon: Menu, label: "Menyen" },
                ...(m.pages ? [{ href: `${EDIT}?ny=1`, icon: Plus, label: "Ny side" }] : []),
                { href: live ? "/" : "/api/forhandsvisning", icon: ExternalLink, label: live ? "Se nettsiden" : "Forhåndsvis", external: true },
              ].map((x) =>
                "external" in x ? (
                  <a key={x.label} href={x.href} target="_blank" rel="noopener" className="glass-pille inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm hover:text-primary">
                    <x.icon className="h-3.5 w-3.5" aria-hidden /> {x.label}
                  </a>
                ) : (
                  <Link key={x.label} href={x.href} className="glass-pille inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm hover:text-primary">
                    <x.icon className="h-3.5 w-3.5" aria-hidden /> {x.label}
                  </Link>
                )
              )}
            </div>
          </div>
        </section>

        {/* Published or not, the steps that make it ready, and the button */}
        <section aria-labelledby="status" className={cn(card, "flex flex-col")}>
          <div className="flex items-center gap-3">
            <ProgressRing done={doneCount} of={steps.length} label="Delene som gjør nettsiden klar" id="fremdrift-nettside" />
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-primary">{live ? "Live" : `${doneCount} av ${steps.length} klart`}</p>
              <h2 id="status" className="text-xl">
                {live ? "Nettsiden er ute" : ready ? "Klar til å publisere" : "Gjør nettsiden klar"}
              </h2>
            </div>
          </div>
          <p className="mt-3 text-sm text-foreground/75">
            {live
              ? "Alle kan se nettsiden, og den kan finnes på Google."
              : ready
                ? "Se gjennom forhåndsvisningen, og publiser når dere er fornøyde."
                : `Til dere publiserer, ser besøkende «Kommer snart». Fyll ut ${missing.map((x) => (x.id === "bedriften" ? "Bedriften min" : x.title.toLowerCase())).join(" og ")} først.`}
            {/* Said before the click (simulering 2026-11-29): «Publiser» sends a business that has not gone live to «Gå live» */}
            {!live && !businessLive && " Å publisere krever at dere går live: dere legger inn kort på neste side."}
          </p>
          <ol className="mt-3 space-y-1">
            {steps.map((x) => (
              <li key={x.id}>
                <Link href={x.href} className={cn("flex items-center gap-2.5 rounded-xl px-2 py-1.5 text-sm transition-colors hover:bg-white/70", !live && next?.id === x.id && "bg-[#FFEC9E]/45")}>
                  {x.done ? <Check className="h-4 w-4 shrink-0 text-ok" aria-label="Gjort" /> : <span className="mx-1 h-2 w-2 shrink-0 rounded-full border border-foreground/35" aria-label="Ikke gjort" />}
                  <span className={cn("flex-1", x.done && "text-foreground/60")}>{x.title}</span>
                  {!live && next?.id === x.id && <span className="rounded-full bg-[#FFEC9E] px-2 py-px text-[11px] font-medium text-[#3d3200]">Neste</span>}
                </Link>
              </li>
            ))}
          </ol>
          <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
            {!live && next && (
              <Link href={next.href} className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
                Fyll ut {next.id === "bedriften" ? "Bedriften min" : next.title.toLowerCase()} <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            )}
            <ActionForm
              action={publishAction}
              submit={live ? "Ta ned nettsiden" : businessLive ? "Publiser nettsiden" : "Gå live og publiser"}
              variant={live ? "outline" : ready ? "yellow" : "outline"}
              className="flex items-center"
              footerClassName="flex flex-row-reverse flex-wrap items-center gap-3"
            >
              <input type="hidden" name="publish" value={live ? "off" : "on"} />
            </ActionForm>
          </div>
        </section>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {/* The team's named drafts */}
        <section aria-labelledby="utkast" className={card}>
          <h2 id="utkast" className={heading}>
            <FileClock className="h-4 w-4 text-foreground/55" aria-hidden /> Utkast
            {drafts.length > 0 && <span className="text-sm font-normal text-muted-foreground">{drafts.length}</span>}
          </h2>
          {drafts.length ? (
            <ul className="mt-3 space-y-1">
              {drafts.slice(0, 5).map((d) => (
                <li key={d.id}>
                  <Link href={`${EDIT}?utkast=${d.id}`} className="flex items-center gap-3 rounded-xl px-2 py-1.5 transition-colors hover:bg-white/70">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{d.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        Lagret {ago(d.updatedAt)}
                        {d.updatedBy && ` av ${d.updatedBy}`}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs font-medium text-primary">Åpne</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">Ingen utkast. Trykk «Lagre» i redigereren for å ta vare på endringer uten å publisere dem, så teamet kan se på dem.</p>
          )}
        </section>

        {/* Who works on the website: their working copies in the builder */}
        <section aria-labelledby="jobber" className={card}>
          <h2 id="jobber" className={heading}>
            <Users className="h-4 w-4 text-foreground/55" aria-hidden /> Jobber på nettsiden
          </h2>
          {workers.length ? (
            <ul className="mt-3 space-y-2">
              {workers.slice(0, 5).map((x) => {
                const now = x.active;
                const based = draftName(x.basedOn);
                return (
                  <li key={x.ownerId} className="flex items-center gap-3">
                    <span className="relative grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent text-xs font-semibold text-accent-foreground" aria-hidden>
                      {initials(x.by || "?")}
                      {now && <span className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-ok" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {x.by || "Noen i teamet"}
                        {x.ownerId === admin.id && <span className="font-normal text-muted-foreground"> (deg)</span>}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {now ? "Aktiv nå" : `Sist ${ago(x.at)}`}
                        {based ? ` · i «${based}»` : ""}
                      </span>
                    </span>
                    {x.changed && <span className="shrink-0 rounded-full bg-warn-soft px-2 py-px text-[11px] font-medium text-warn">Ikke lagret</span>}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">Ingen har redigert nettsiden de siste to ukene.</p>
          )}
        </section>

        {/* What has changed lately, and by whom */}
        <section aria-labelledby="endringer" className={cn(card, "md:col-span-2 xl:col-span-1")}>
          <h2 id="endringer" className={heading}>
            <CloudUpload className="h-4 w-4 text-foreground/55" aria-hidden /> Siste endringer
          </h2>
          {events.length ? (
            <ol className="mt-3 space-y-2.5">
              {events.map((e) => {
                const Icon = EVENT_ICONS[e.kind] ?? FileText;
                return (
                  <li key={e.id} className="flex gap-3">
                    <span className={cn("mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full", e.kind === "publisert" ? "bg-accent text-accent-foreground" : "bg-secondary text-foreground/55")} aria-hidden>
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <span className="min-w-0 text-sm">
                      <span className="block">{e.text}</span>
                      <span className="block text-xs text-muted-foreground">
                        {e.by || "Noen i teamet"} · {ago(e.at)}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">Når noen publiserer, lagrer et utkast eller slår noe av og på, står det her, med hvem som gjorde det.</p>
          )}
        </section>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {/* The pages and functions, each on or off, and what they need */}
        <Link href={SETTINGS} className={cn(card, "hjem-kort group block")}>
          <span className={heading}>
            <Settings2 className="h-4 w-4 text-foreground/55" aria-hidden /> Sider og funksjoner
          </span>
          <span className="mt-2 block text-sm text-foreground/70">
            Hvilke sider nettsiden har, hva hver trenger, og det som står på alle sidene: Om oss, nettbutikken, gavekort, timebestilling og egne sider.
          </span>
          <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary">
            Innstillinger for nettsiden <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
          </span>
        </Link>

        {/* Who has access, and an invitation for a developer or a designer */}
        <section aria-labelledby="teamet" className={card}>
          <h2 id="teamet" className={heading}>
            <Users className="h-4 w-4 text-foreground/55" aria-hidden /> Teamet
          </h2>
          <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Hvem som har tilgang">
            {people.slice(0, 8).map((p) => (
              <li key={p.email} title={p.name || p.email} className="grid h-8 w-8 place-items-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">
                {initials(p.name || p.email)}
              </li>
            ))}
            {people.length > 8 && <li className="grid h-8 w-8 place-items-center rounded-full bg-secondary text-xs text-muted-foreground">+{people.length - 8}</li>}
          </ul>
          <p className="mt-3 text-sm text-foreground/70">Får dere hjelp av en utvikler eller designer, kan dere invitere dem hit. De får samme tilgang som dere til hele admin.</p>
          <Link href="/admin/tilganger" className="mt-3 inline-flex items-center gap-1.5 rounded-full border bg-card px-3.5 py-1.5 text-sm font-medium hover:border-primary/40">
            <UserPlus className="h-4 w-4" aria-hidden /> Inviter en utvikler eller designer
          </Link>
        </section>

      </div>
    </div>
  );
}
