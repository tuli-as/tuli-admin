// Types for the business register (src/db/platform-schema.ts). No server code here, so client
// components may import them.

import { PLUGIN_LABELS, type PluginId } from "@/plugins/registry";
import type { PluginBlockType } from "@/plugins/site";

export type TenantStatus = "active" | "paused";

/** The business's plan: gratis (not live yet; «prøve» is the old name), aktiv (pays, or set up by Tuli), pause (no longer pays), avsluttet (ended by Tuli). src/lib/billing/rules.ts */
export type TenantPlan = "gratis" | "prøve" | "aktiv" | "pause" | "avsluttet";

/** How far the automatic setup of a sign-up has come (src/lib/tenant/provision.ts) */
export type SignupState = "ny" | "database" | "innlogging" | "migrert" | "bedrift" | "eier" | "ferdig" | "feilet";

/**
 * What a business has switched on. A missing key = off. One key per plugin in src/plugins/registry.ts
 * (docs/plugins.md); what each one is, stands in its manifest (src/plugins/<id>/plugin.ts).
 */
export type TenantModules = { [K in PluginId]?: boolean };

/** The name of each function (from the plugins' manifests) */
export const MODULE_LABELS: Record<keyof TenantModules, string> = PLUGIN_LABELS;

/** The business's details, texts and choices */
/** Text on the standard site's home and about pages, edited in Admin → Innstillinger → Nettside */
/** A link the owner picks for a button or the menu: a page on the site (src/lib/tenant/site-design.ts) */
export interface SiteLink {
  label: string;
  href: string;
  /** Only the hero's buttons: filled or with a border (missing: the first filled, the second with a border) */
  variant?: "fylt" | "kant";
  /** Only the hero's buttons: colour, shape and size */
  look?: ButtonLook;
  /** Only the menu: on large screens, not in the menu on phones */
  wide?: true;
}

/** A button's own look, chosen when it is clicked in the website builder (Ryan 2026-11-24) */
export interface ButtonLook {
  /** Its colour (the fill, or the border and text when it has a border); missing = the site's */
  color?: Surface;
  /** Missing = as the site's other buttons (Stil → Knapper) */
  shape?: "rund" | "myk" | "firkantet";
  /** Missing = large, as before */
  size?: "s" | "m" | "l";
  /** A small picture before the words (a customer's «Bestill time», Ryan 2026-11-26); missing = none */
  icon?: "kalender" | "pil" | "instagram";
}

/** Who took a photo from Unsplash, shown with it (Unsplash's guidelines) */
export interface PhotoCredit {
  name: string;
  url: string;
}

export interface SiteContent {
  hero?: {
    title?: string;
    text?: string;
    image?: string;
    imageCredit?: PhotoCredit;
    /** Up to two buttons; missing = the default ones (Bestill time, the shop, Kontakt oss) */
    buttons?: SiteLink[];
    /** «hel»: almost the whole screen (a customer's, Ryan 2026-11-26) */
    height?: "hel" | "stor" | "middels" | "liten";
    /** A silent video over the picture, playing on a loop (a file uploaded here); the picture shows while it loads */
    video?: string;
    /** Its own video on phones (upright); missing = the same video */
    mobileVideo?: string;
    /** false: no dark shade over the picture (a light picture with dark text, a customer's) */
    shade?: false;
    /** A round stamp in the top corner, such as «Ren natur, bedre smak» (a picture); missing = none */
    stamp?: string;
    /** What the picture shows, for screen readers and Google (Ryan 2026-12-13); missing = decoration */
    imageAlt?: string;
    /** Its own picture on phones (upright); missing = the same picture */
    mobileImage?: string;
    /**
     * On phones: the texts and buttons above the picture, centred on this colour, and the picture under them
     * (a customer's, Ryan 2026-11-27); missing = the texts over the picture, as on big screens
     */
    mobileStack?: `#${string}`;
    /** The texts and buttons in the middle of it; missing = at the bottom, to the left */
    align?: "midten";
    /** A wavy edge that drips from the bottom over the page (a customer's, Ryan 2026-11-26); missing = straight */
    edge?: "bolge";
    /** The wavy edge's colour (such as the colour at the bottom of its picture); missing = the site's colour */
    edgeColor?: `#${string}`;
    /** Its background where there is no picture; missing = the colour */
    bg?: Surface;
    looks?: TextLooks;
    /** Texts, pictures, cards, videos and buttons under the buttons, as in a section (Ryan 2026-11-24) */
    elements?: SiteElement[];
    columns?: 2 | 3 | 4;
    /**
     * The title, the text and the buttons are elements too (Ryan 2026-11-24: so they can be moved and
     * deleted like the rest); title, text and buttons above are then not used, except the title, kept
     * as the first heading's words for the admin's checklist. Missing: as before (heroAsElements).
     */
    ordered?: true;
  };
  about?: { title?: string; text?: string; image?: string; imageCredit?: PhotoCredit; looks?: TextLooks; hide?: ("title" | "text")[] };
  /** Short lines under «Dette tilbyr vi» on the home page */
  offers?: string[];
  /** Before blocks: the order of the three fixed sections. Read only to carry an old choice over. */
  sections?: { id: "om-oss" | "kort" | "kontakt"; on: boolean }[];
  /** The home page under the hero: its sections in order; missing = the default ones (site-design.ts) */
  blocks?: SiteBlock[];
  /** «Mine sider»: pages the owner made in the website builder, each from a template, at /<slug> */
  pages?: SitePage[];
}

/** A page the owner made in the website builder (Mine sider) */
export interface SitePage {
  id: string;
  /** The address: /<slug>. «om-oss» takes the place of the template's own Om oss page. */
  slug: string;
  title: string;
  /** For Google and when shared */
  description?: string;
  /** The template it was made from (site-design.ts), for the list in the admin */
  template?: string;
  blocks: SiteBlock[];
  looks?: TextLooks;
  /** Its name and description not shown on top (Ryan 2026-11-26): the first section has the page's heading */
  hideHeader?: true;
  /** A big picture behind its name at the top (a customer's Gården, Ryan 2026-11-26); missing = plain */
  image?: string;
  imageAlt?: string;
  /** A small text over its name */
  eyebrow?: string;
}

/**
 * How one text looks, chosen in the text toolbar in the website builder (Ryan 2026-11-22). Missing =
 * the template's own. Drawn with data attributes and the rules in globals.css (`[data-font]` etc).
 */
export interface TextLook {
  font?: "klassisk" | "moderne" | "elegant";
  size?: "s" | "m" | "l" | "xl";
  align?: "venstre" | "midten" | "hoyre";
  /** Its colour (Ryan 2026-11-24); missing = the section's */
  color?: Surface;
  /**
   * Only a text the owner added (an element): a heading, a paragraph (Ryan 2026-11-24), or a small text in
   * capitals over a heading («over», Ryan 2026-11-26); missing = paragraph
   */
  tag?: "h1" | "h2" | "h3" | "p" | "over";
  /** A heading shown as the business's logo, with its words for screen readers (a customer's, Ryan 2026-11-26) */
  logo?: true;
  /** Only a small text («over»): a line before it */
  line?: true;
}
/** The looks of a part's texts, by field ("title", "text", "description") */
export type TextLooks = Partial<Record<string, TextLook>>;

/**
 * Something the owner adds to a section in the website builder, under its own content (Ryan
 * 2026-11-22): a text, a picture, a video (YouTube, Vimeo or a file uploaded here), a button to a page
 * on the site or another address, or a card (picture, title, text and a link, Ryan 2026-11-23). The
 * section can lay them out in two or three columns (`columns`).
 */
export type SiteElement =
  | { id: string; kind: "tekst"; text: string; look?: TextLook }
  | {
      id: string;
      kind: "bilde";
      src: string;
      alt?: string;
      credit?: PhotoCredit;
      size?: "liten" | "middels" | "stor";
      /** The picture is the page's heading (a logo or a wordmark), its description read aloud (Ryan 2026-11-26) */
      heading?: true;
      /** Its own picture on phones, such as the wordmark centred (a customer's, Ryan 2026-11-27); missing = the same */
      mobileSrc?: string;
    }
  | { id: string; kind: "video"; url: string }
  | { id: string; kind: "knapp"; label: string; href: string; variant?: "fylt" | "kant"; look?: ButtonLook }
  | {
      id: string;
      kind: "kort";
      title: string;
      text?: string;
      image?: string;
      alt?: string;
      credit?: PhotoCredit;
      href?: string;
      looks?: TextLooks;
      /** The words of its link; missing = «Les mer» (Ryan 2026-11-26) */
      cta?: string;
      /** A small line under the title, such as a person's role */
      subtitle?: string;
      /** More text, behind «Les mer» on the card */
      more?: string;
      /** Without frame and background: the picture with the texts under it (a person, a team) */
      open?: true;
      /** The picture square or upright; missing = landscape */
      shape?: "kvadrat" | "staende";
    }
  /** A list: numbered steps, ticks, or numbers with lines between (Ryan 2026-11-26) */
  | { id: string; kind: "liste"; style?: "steg" | "hake" | "tall"; items: { title?: string; text: string }[] };

/**
 * The kinds of section a home page can have (src/lib/tenant/site-design.ts says what each is):
 * content the owner writes, the site's own parts, and sections that show a function's own data.
 */
/** The template's own sections */
export type CoreBlockType =
  | "tekst-bilde"
  | "tekst"
  | "punkter"
  | "galleri"
  | "omtaler"
  | "faq"
  | "cta"
  | "kolonner"
  | "om-oss"
  | "kontakt"
  | "snarveier"
  | "sitat";

/** The template's sections and the functions' (`blocks` in src/plugins/<id>/site.ts) */
export type BlockType = CoreBlockType | PluginBlockType;

/** One section on the home page. Each kind uses the fields it needs. */
export interface SiteBlock {
  /** Its own id, so it can be moved, edited and clicked in the preview */
  id: string;
  type: BlockType;
  on: boolean;
  title?: string;
  text?: string;
  image?: string;
  imageCredit?: PhotoCredit;
  imageSide?: "venstre" | "hoyre";
  button?: SiteLink;
  /** A small text in capitals over the heading (Ryan 2026-11-26) */
  eyebrow?: string;
  /** Points, questions and answers, or quotes (title = who said it; rating 1–5 and meta, such as «Google · mars 2025») */
  items?: { title: string; text?: string; looks?: TextLooks; rating?: number; meta?: string }[];
  /** What the picture shows, for screen readers (Ryan 2026-11-26); missing = decoration */
  imageAlt?: string;
  /** The picture upright, or upright with a round top (Bilde og tekst); missing = landscape */
  imageShape?: "staende" | "bue";
  /** «stor»: the picture wide and the text narrow beside it (Bilde og tekst); missing = half each */
  imageSize?: "stor";
  /** A second, smaller picture over the corner of the first (a customer's, Ryan 2026-11-26) */
  image2?: string;
  image2Alt?: string;
  /** A short text on the picture */
  imageCaption?: string;
  /**
   * Another layout: «rull» quotes that scroll by on their own (Omtaler), «side» the heading beside the text
   * and «ingress» to the left with the heading as a big introduction (Tekst), «kort» the contact details in
   * a dark card and «kart» with a map (Finn oss), «karusell» pictures in a row to swipe (Bildegalleri).
   * Missing = the usual one.
   */
  layout?: "rull" | "side" | "ingress" | "kort" | "kart" | "karusell";
  /** What each picture in the gallery shows, in the same order as images */
  alts?: string[];
  /** Omtaler: the rating where the reviews are, with a link there (such as Google) */
  summary?: { rating: number; count: number; url: string; source: string };
  /** Its address on the page, for links to it (/om-oss#team) */
  anchor?: string;
  /** A wavy edge at the top, in its own background (a customer's, Ryan 2026-11-26); missing = straight */
  edge?: "bolge";
  /** Close to the section above, without air over it («Rolig», a customer's, Ryan 2026-12-13) */
  flush?: true;
  /** A gallery's pictures */
  images?: string[];
  /** Its background; missing = the page's own */
  bg?: Surface;
  looks?: TextLooks;
  /** What the owner added under the section's own content */
  /** Its own heading or text hidden from visitors (Ryan 2026-11-24): the element toolbar's «Skjul» */
  hide?: ("title" | "text")[];
  elements?: SiteElement[];
  /** The added things side by side, in two, three or four columns (one or two on phones); missing = under each other */
  columns?: 2 | 3 | 4;
}

/**
 * Shades of the layout «Luftig» that are the business's own; a missing one is made from its colour, page
 * and footer (src/lib/tenant/luftig.ts)
 */
export type SiteTones = Partial<
  Record<
    | "ink" | "inkSoft" | "line" | "field" | "buttonText"
    | "menu" | "menuText" | "menuLink"
    | "footerText" | "footerSoft" | "footerMuted" | "footerLine" | "footerHover" | "credit" | "creditText",
    `#${string}`
  >
>;

/** The look of the standard template (Admin → Nettside → Rediger → Stil) */
export interface SiteDesign {
  /**
   * The whole layout: «luftig» has a wide page, large headings, a see-through header, a menu over the whole
   * screen on phones, and its own footer and cookie banner (src/components/sites/luftig, from a customer's
   * own site); «rolig» keeps the standard header and footer, with more air, narrower sections and quiet
   * buttons (src/components/sites/rolig, from a customer's own pages); missing = the standard one
   */
  layout?: "luftig" | "rolig";
  /** Shades of its own: all of them in «luftig», the buttons' and the footer's text in «rolig» */
  tones?: SiteTones;
  buttons?: "rund" | "myk" | "firkantet";
  cards?: "rund" | "myk" | "firkantet";
  /** Headings in the classic serif, a modern sans, or Bodoni (a customer's, Ryan 2026-11-26) */
  font?: "klassisk" | "moderne" | "bodoni";
  /** The running text: missing = the template's (DM Sans), «figtree» (Ryan 2026-11-26) */
  text?: "figtree";
  /** The colour of the small texts over the headings (such as a honey colour); missing = grey */
  accent?: `#${string}`;
  /** The header: see-through over the hero (missing), or a surface of its own */
  header?: Surface;
  /** The footer's background; missing = dark, from the colour */
  footer?: Surface;
  /** The page itself behind the sections; missing = the template's paper */
  page?: Surface;
  /** The footer's «Snarveier», chosen by the owner (Ryan 2026-11-24); missing = the default ones */
  footerLinks?: SiteLink[];
  /** false: no «Bli medlem» in the footer (the club is still there) */
  footerMember?: false;
  /** false: no payment logos in the footer */
  footerPayments?: false;
  /** A logo of its own in the footer, shown as it is (such as an emblem, Ryan 2026-11-26) */
  footerLogo?: string;
  /** The heading over the shortcuts; missing = «Snarveier» */
  footerLinksTitle?: string;
  /** Only «luftig»: the lines under the footer's logo; missing = the address */
  footerText?: string;
  /** The words on buttons in capitals, spaced out (a customer's, Ryan 2026-11-26); missing = as written */
  buttonText?: "store";
  /** The logo in the header: «bred» for a wide wordmark, low and wide (a customer's); missing = tall */
  logo?: "bred";
}

/**
 * How the web shop shows its products (Ryan 2026-11-26: what a customer's own pages did, for every
 * business). Each part is off when missing, so the shop looks as before.
 */
export interface ShopLook {
  /** Each product's own colour behind its picture, its sticker, and its tagline in its colour */
  colours?: true;
  /** The sizes with their prices and «Legg i handlekurv» on every card in the shop */
  buyOnCard?: true;
  /** The shop's heading on /produkter; missing = the name of the group or «Nettbutikk» */
  title?: string;
  /** The small text over the heading on /produkter; missing = «<name> nettbutikk» */
  eyebrow?: string;
  /** No search, filters or sorting: just the products, in the shop's order (few products) */
  noFilters?: true;
  /** Under the heading on /produkter, such as how it is sent */
  intro?: string;
  /** On every product page under its facts, when the product has no description of its own */
  productText?: string;
  /** Facts on every product page after its ingredients, such as «Opprinnelse: Norge» */
  details?: { label: string; value: string }[];
  /** Small print under each product and the shop, such as «Honning skal ikke gis til barn under 1 år.» */
  fine?: string;
  /** The next product at the bottom of a product page, in its colour */
  next?: true;
  /** The small text over the next product's name, such as «Neste sort»; missing = «Neste» */
  nextLabel?: string;
  /** Over the product's name, the place it belongs, such as «Sortene» on the home page; missing = the shop and the group over the picture */
  crumb?: SiteLink;
  /** The promises on a product page (delivery, returns …); missing = the standard ones, [] = none */
  promises?: string[];
}

/** A background the owner picks: one of the site's own (from its colour), or a colour of their own */
export type Surface = "lys" | "farge" | "mork" | "hvit" | `#${string}`;

export interface TenantSettings {
  /** Public address, e.g. "https://lindehud.no" */
  siteUrl: string;
  /**
   * Functions that are on but hidden from the visitors while the business builds them (Admin → Oversikt
   * → «Vis for kundene», Ryan 2026-11-29): not in the menu, the sections or the pages of the website,
   * but in the admin and in the owner's preview
   */
  hiddenOnSite?: string[];
  /**
   * The domain in EMAIL_FROM (e.g. lindehud.no) is verified in Tuli's Resend account, so e-mail may go out
   * from it (src/lib/tenant/platform-keys.ts, docs/epost.md). Without it the business sends from Tuli's
   * address with its own name. Set with `npm run tenant -- email-domain <id> on|off`.
   */
  emailFromVerified?: boolean;
  companyName: string;
  orgNumber: string;
  phone: string;
  email: string;
  address: string;
  openingHours: { days: string; hours: string; schema: string }[];
  bookingUrl?: string;
  instagramHandle?: string;
  instagramUrl?: string;
  facebookUrl?: string;
  /** pickupLabel: what pickup is called in the cart and e-mails ("Hentes i klinikken") */
  /** pickupInCart: the customer may choose pickup (free) in the cart, before paying */
  /**
   * pickupChoice false: the customer does not choose a pickup point in the cart, and the carrier picks the
   * nearest or the mailbox (Ryan 2026-11-27: Bring's choice of pickup point costs extra on
   * the label, 128 kr instead of 64–79 kr)
   */
  shipping: {
    freeThreshold: number | null;
    cost: number;
    pickupLabel?: string;
    pickupInCart?: boolean;
    pickupChoice?: false;
    /** When the business set its shipping price itself (Admin → Frakt); missing = not yet */
    setAt?: string;
    /**
     * The shipping products to choose from on the order when the label is made, the first chosen to begin
     * with (Ryan 2026-11-27: «Pakke i postkassen» and «Pakke til hentested»); missing = the
     * one product in PROFRAKT_AGREEMENT_ID and PROFRAKT_PRODUCT
     */
    labelProducts?: { agreement: number; product: string; label: string; /** A short line under its name, such as «Bring velger nærmeste» */ hint?: string }[];
  };
  club?: { name: string; welcomeCode: string };
  giftCards?: { amounts: number[]; min: number; max: number; validYears: number; /** "LINDE" in LINDE-7KQ4-M2XP */ codePrefix?: string; /** Where it can be used, for the gift card e-mail */ usage?: string };
  /** Logo (a path under public/ or a full URL) and the browser's theme colour */
  brand?: {
    logo: string;
    themeColor?: string;
    /** Short line under the logo in the footer */
    tagline?: string;
    /** Browser tab icon and home screen icon (paths under public/, per business: the app folder's own icon files would be shared by every domain) */
    icon?: string;
    appleIcon?: string;
    /**
     * No longer used: the admin has Tuli's own look for every business since 2026-11-18 (`.tuli` in
     * src/app/globals.css). Kept so old settings still read.
     */
    admin?: { primary: string; primaryForeground?: string; accent?: string };
  };
  /** Titles and descriptions for search engines and sharing */
  seo?: { title: string; titleTemplate: string; description: string; shareDescription?: string; /** Shorter, for X/Twitter */ shortDescription?: string };
  /** Google Analytics 4 (G-…) and the Search Console verification code ("HTML tag" method) */
  analytics?: { gaId?: string; googleSiteVerification?: string };
  /**
   * Who runs the login (docs/egen-innlogging.md, fase 3): "neon" (default) is the business's own
   * Neon Auth; "tuli" is Better Auth run by the platform on the same neon_auth tables, with Google
   * through Tuli-konto on app.tuli.no (src/lib/auth/bedrift.ts). Switched per business, test
   * businesses first.
   */
  auth?: "neon" | "tuli";
  /** How Google sees the business (schema.org), and its name in local search */
  schema?: { type: "MedicalClinic" | "Store" | "LocalBusiness"; localName?: string; alternateNames?: string[] };
  /** MVA in percent for new products (25 when missing; 15 for food such as honey) */
  defaultVatRate?: number;
  /** Map link for the address, e.g. a Google Maps search */
  mapsUrl?: string;
  /**
   * Stripe Connect (fase 1, steg 8): the business's account under Tuli's Stripe platform. While
   * `active` is false (onboarding not finished) the business keeps using its own STRIPE_SECRET_KEY.
   */
  /** via «oauth»: its own Stripe account from before, connected to Tuli with OAuth (src/lib/stripe/oauth.ts) */
  stripeConnect?: { accountId: string; active: boolean; via?: "oauth" };
  /** Tuli has let this business connect to Stripe through the platform (Admin → Betaling) */
  stripeConnectAllowed?: boolean;
  /** Tuli's own test business (tulitest): left out of the panel's numbers (Ryan 2026-11-27) */
  test?: true;
  /** Pays nothing for the platform (Ryan 2026-11-27): 0 kr in Abonnementer, and never billed */
  free?: true;
  /** What the business chose at sign-up (src/lib/tenant/industry.ts); missing for businesses set up by Tuli and older sign-ups */
  industry?: "klinikk" | "salong" | "butikk" | "nettbutikk" | "annet";
  /** The trade chosen at sign-up, finer than the industry («frisor», «tannlege»; src/lib/tenant/trades.ts); missing for sign-ups before 2026-11-29 */
  trade?: string;
  /** Its subscription to Tuli in Tuli's Stripe (src/lib/billing, docs/abonnement.md); only businesses that signed up themselves */
  billing?: TenantBilling;
  /**
   * Old addresses sent on to new ones (308), such as after moving from another site: «/sort/:slug» →
   * «/produkter/:slug» (src/lib/tenant/redirects.ts, `npm run tenant -- redirects`). Also files. Never /admin or /api.
   */
  redirects?: { from: string; to: string }[];
  /**
   * Every site uses the standard template. «standard» is set for a business set up by Tuli when its site is made of
   * the template's sections, so it can edit it in the builder (siteEditor, admin-mode.ts).
   */
  theme?: "standard";
  /** The admin as for a business that signed up itself, for one set up by Tuli (admin-mode.ts, Ryan 2026-11-24) */
  selfServeAdmin?: boolean;
  /** Texts that differ per business, with neutral defaults (src/lib/tenant/copy.ts) */
  copy?: Partial<Record<import("./copy-keys").CopyKey, string>>;
  /** How the web shop shows its products (Ryan 2026-11-26: a customer's, for every business); missing = as before */
  shopLook?: ShopLook;
  content?: SiteContent;
  /** Standard template: the look of buttons, cards and headings */
  design?: SiteDesign;
  /** Standard template: the menu at the top, and its button; missing = the default links */
  nav?: {
    items: SiteLink[];
    cta?: (SiteLink & { show: boolean }) | null;
    /** «Logg inn / Min side» in the header, when there is something to log in for; missing = shown */
    account?: boolean;
    /** The cart in the header, with the online shop; missing = shown */
    cart?: boolean;
    /** The social media (social) as small icons in the header (Ryan 2026-11-26); missing = not shown */
    social?: true;
    /** Only «luftig»: a magnifying glass in the header, and where it goes (its label for screen readers) */
    search?: SiteLink;
    /** Only «luftig»: a short line at the bottom of the menu on phones, such as where the business is */
    note?: string;
  };
  /** Standard template: the footer's links to social media */
  social?: { instagram?: string; facebook?: string; tiktok?: string; linkedin?: string; x?: string };
  /**
   * Standard template: what the owner has changed in the editor but not published. The preview shows
   * it; visitors see the settings above until it is published (src/lib/tenant/self-serve.ts).
   */
  siteDraft?: SiteDraft;
  /** Tuli's fee on each card payment through Stripe Connect. Missing = 0 kr */
  platformFee?: { percent: number; fixedOre: number };
}

/** Everything the website editor saves, as a draft or published */
export interface SiteDraft {
  content: SiteContent;
  design: SiteDesign;
  nav: TenantSettings["nav"];
  social: TenantSettings["social"];
  themeColor: string;
  logo: string;
  tagline: string;
  phone: string;
  email: string;
  address: string;
  openingHours: TenantSettings["openingHours"];
  /**
   * Changes to the texts on the functions' own pages (Gavekort, Kundeklubb, Behandlinger; Ryan
   * 2026-12-16): the text, or "" = back to the standard one. Only the changes, laid over settings.copy
   * when the draft is shown or published, so the business's other texts stay as they are.
   */
  texts?: Record<string, string>;
}

/** "Storgata 2, 2317 Hamar" → its parts (Norwegian four-digit postcode) */
export function parseAddress(address: string): { street: string; postcode: string; city: string } {
  const parts = address.split(",").map((p) => p.trim());
  const [, postcode = "", city = ""] = /^(\d{4})\s+(.+)$/.exec(parts.at(-1) ?? "") ?? [];
  return { street: postcode ? parts.slice(0, -1).join(", ") : address, postcode, city };
}

/**
 * A business's subscription to Tuli (198 kr per user per month, src/lib/billing), as Stripe last told us.
 * Written by the webhook (/api/stripe/abonnement), the return from Checkout and the nightly job.
 */
export interface TenantBilling {
  /** The business as a customer in Tuli's Stripe (cus_…) */
  customerId?: string;
  /** Its subscription (sub_…), once a card is added */
  subscriptionId?: string;
  /** Stripe's status: trialing (card added, trial running), active, past_due (a charge failed, Stripe retries), canceled, unpaid … */
  status?: string;
  /** Users Stripe charges for */
  quantity?: number;
  /** ISO time of the next charge (end of the current period or trial) */
  periodEnd?: string;
  /** ISO time the subscription ends, when it is cancelled */
  cancelAt?: string;
  card?: { brand: string; last4: string };
  /** The reminders already sent by e-mail, so none goes twice («3-dager:2026-12-01», «frist:…», «stengt:…») */
  notices?: string[];
  updatedAt: string;
}
