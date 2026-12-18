import { requireAdminPage } from "@/lib/auth/admin";
import { getTenant } from "@/lib/tenant/context";
import Builder from "../editor/Builder";
import {
  BLOCK_TYPES,
  blockAvailable,
  blocksOf,
  DEFAULT_NAV,
  linkOptions,
  liveLinks,
  heroAsElements,
} from "@/lib/tenant/site-design";
import { constantsOf } from "@/lib/tenant/site-constants";
import { applyDraft } from "@/lib/tenant/render";
import { loadTenantById } from "@/lib/tenant/registry";
import { listPublishedPages } from "@/plugins/pages/api/pages";
import { hasUnsplash } from "@/lib/unsplash";
import { builderDrafts } from "@/lib/tenant/self-serve";
import { siteEditor } from "@/lib/tenant/admin-mode";
import { isLive } from "@/lib/live/rules";
import { PLUGIN_TEXTS } from "@/plugins/site";
import { moduleOn } from "@/lib/tenant/modules";
import { copyText } from "@/lib/tenant/copy";
import { wordsFor } from "@/lib/tenant/words";
import type { CopyKey } from "@/lib/tenant/copy-keys";
import type { TextsPage } from "../editor/TextsForm";

export const metadata = { title: "Rediger nettsiden" };
export const dynamic = "force-dynamic";

/** Admin → Nettside → Rediger: the texts, images, colour and contact details, with the website beside them */
export default async function EditSitePage({
  searchParams,
}: {
  searchParams: Promise<{ side?: string; ny?: string; mal?: string; seksjon?: string; panel?: string; utkast?: string }>;
}) {
  const { side, ny, mal, seksjon, panel, utkast } = await searchParams;
  const admin = await requireAdminPage();
  const tenant = await getTenant();
  const live = tenant.settings;
  // The builder with sections (admin-mode.ts)
  const selfServe = siteEditor(tenant) !== null;
  // The drafts, and what this person was working on last time (drafts.ts, Ryan 2026-11-24), read fresh
  const { drafts, working } = selfServe ? await builderDrafts(admin) : { drafts: [], working: null };
  const fresh = (await loadTenantById(tenant.id))?.settings ?? live;
  const s = applyDraft(fresh, working?.data);
  if (!selfServe) {
    return (
      <div className="mx-auto max-w-3xl">
        <h1 className="text-3xl md:text-4xl">Nettside</h1>
        <p className="mt-3 text-foreground/70">
          Nettsiden til {tenant.name} er laget av Tuli. Ta kontakt med Tuli for
          å endre den.
        </p>
      </div>
    );
  }
  const c = s.content ?? {};
  const k = constantsOf({ ...tenant, settings: s });
  const links = linkOptions(
    tenant.modules,
    tenant.modules.pages ? await listPublishedPages() : [],
  );
  // The texts on the functions' own pages, with the business's own (as published) and what the page shows
  // without them (Ryan 2026-12-15). {brand} and the other values filled in, as on the page. The changes in
  // the draft are in `initial.texts`.
  const vars = { brand: k.BRAND_NAME, min: k.GIFT_CARD_MIN, years: k.GIFT_CARD_VALID_YEARS, club: k.CLUB_NAME || "Kundeklubb", code: k.CLUB_WELCOME_CODE, phone: k.PHONE };
  const own = fresh.copy ?? {};
  // As the pages say it when the business has not written its own (GiftCardShopPage, kundeklubb/page.tsx)
  const noMail = Boolean(fresh.industry) && !tenant.modules.newsletter;
  const standardFor = (key: CopyKey) =>
    key === "gavekort.text" && !tenant.modules.shop
      ? `Et gavekort fra ${k.BRAND_NAME} kan brukes hos oss.`
      : key === "kundeklubb.intro" && noMail
        ? `Gratis medlemskap hos ${k.BRAND_NAME}.`
        : key === "kundeklubb.medlem" && noMail
          ? "Medlemskortet finner du under Min konto."
          : copyText({ industry: fresh.industry, schema: fresh.schema }, key, vars);
  const texts: TextsPage[] = PLUGIN_TEXTS.filter((p) => moduleOn(tenant.modules, p.module)).map((p) => ({
    id: `tekster-${p.module}`,
    label: p.module === "treatments" ? wordsFor(fresh).Services : p.page.label,
    href: p.page.href,
    fields: p.fields.map((f) => ({
      ...f,
      value: own[f.key] ? copyText({ copy: { [f.key]: own[f.key] } }, f.key, vars) : "",
      // An empty text of its own hides it on the page
      standard: own[f.key] === "" ? "" : standardFor(f.key),
    })),
  }));
  const host = s.siteUrl.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const available = BLOCK_TYPES.filter((type) =>
    blockAvailable(type, tenant.modules),
  );
  const features = {
    account: Boolean(
      tenant.modules.shop || tenant.modules.club || tenant.modules.booking,
    ),
    cart: Boolean(tenant.modules.shop),
  };
  return (
    // The website builder on wide screens (editor/Builder.tsx): the website fills the page and is edited
    // where it is, with a toolbar at the top (Ryan 2026-11-22). The admin menu goes narrow while it is open
    // (ROOMY in AdminRail). Not on phones and tablets held upright: AdminRail says to use a larger screen
    // there (desktop-only.ts, Ryan 2026-11-28).
    <div className="hidden h-full lg:-mx-4 lg:block">
        <Builder
          drafts={drafts}
          basedOn={working?.basedOn ?? null}
          host={host}
          links={links}
          available={available}
          hasDraft={Boolean(working?.changed)}
          published={tenant.sitePublished}
          businessLive={isLive(tenant)}
          unsplash={hasUnsplash()}
          canMakePages={Boolean(tenant.modules.pages)}
          features={features}
          startPage={side}
          startNew={ny === "1"}
          // Links from Nettside (Ryan 2026-11-29): a page from this template, this section, or this panel
          startTemplate={mal}
          startDraft={utkast}
          aboutPage={tenant.modules.about !== false}
          startSection={seksjon}
          startPanel={panel === "header" || panel === "footer" ? panel : undefined}
          // The web shop's look, edited in the builder beside the shop (Ryan 2026-11-29)
          shopLook={tenant.modules.shop ? (fresh.shopLook ?? {}) : undefined}
          texts={texts}
          initial={{
            content: {
              ...c,
              // The hero as elements, the same way the preview draws it (heroAsElements, Ryan 2026-11-24)
              hero: {
                ...c.hero,
                ordered: true,
                elements: heroAsElements(c.hero ?? {}, { brandName: k.BRAND_NAME, tagline: s.brand?.tagline, bookingUrl: k.BOOKING_URL, modules: tenant.modules }),
                title: undefined,
                text: undefined,
                buttons: undefined,
                looks: undefined,
              },
              blocks: blocksOf(c, tenant.modules),
              pages: c.pages ?? [],
              sections: undefined,
            },
            design: s.design ?? {},
            nav: s.nav ?? {
              items: liveLinks(DEFAULT_NAV, tenant.modules),
              cta: tenant.modules.booking
                ? { label: "Bestill time", href: "/bestill", show: true }
                : null,
            },
            social: s.social ?? {},
            themeColor: s.brand?.themeColor ?? "",
            logo: s.brand?.logo ?? "",
            tagline: s.brand?.tagline ?? "",
            phone: s.phone,
            email: s.email,
            address: s.address,
            openingHours: s.openingHours
              .map((h) => `${h.days}: ${h.hours}`)
              .join("\n"),
            // Changes to the texts on the functions' own pages, not published yet
            texts: working?.data.texts ?? {},
          }}
        />
    </div>
  );
}
