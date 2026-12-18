import type { Package } from "lucide-react";
import type { TenantModules } from "@/lib/tenant/types";
import type { PluginId } from "./registry";
import type { Readiness, ReadyContext, ReadyItem } from "./ready";

// Det en plugin legger til i adminpanelet (docs/plugins.md, fase 2), i src/plugins/<id>/admin.ts: menypunktene, med
// ikoner, kortet på Funksjoner og listen «Før kundene kan bruke den». Egen fil ved siden av manifestet, fordi
// manifestet også leses av proxyen og skal være uten React.

export interface AdminMenuItem {
  href: string;
  label: string;
  icon: typeof Package;
  /** Only for a business that signed up itself (or has its admin, admin-mode.ts) */
  selfServe?: true;
  /** Only where the website is made in the builder (signed up itself, not «admin» only) */
  builder?: true;
  /** Hidden until one of these is switched on: nothing to see there before */
  needsAny?: (keyof TenantModules)[];
  /** Pages that open under it in a drop-down (Nettside: Sider, Blogg) */
  children?: AdminMenuItem[];
  /** Other pages it stands for, so it is the chosen one on them too (Innstillinger: Betaling …) */
  also?: string[];
  /** A drop-down without a page of its own (Salg): the row only opens and closes it, and starts open */
  section?: true;
  /** A section's own overview page, for a business that signed up itself (Salg → /admin/butikk) */
  overview?: string;
  /** A shorter name for the bar at the bottom on phones */
  short?: string;
  /** Its name for a business that signed up itself (Ordrer → Nettordrer, Ryan 2026-11-24) */
  selfServeLabel?: string;
  /** Its place in the bar at the bottom on phones and in what is fetched first (lower first; without it, not there) */
  primary?: number;
  /** Named with the industry's word for what is on the price list («Tjenester» for a salon) */
  servicesLabel?: true;
}

/** A function as Funksjoner, Oversikt and the search show it, for what the business switches on itself */
export interface FunctionCard {
  /** Its name in the menu, short */
  label: string;
  /** Its name here, saying what it is (Ryan 2026-11-28: «Mine sider» says little to someone new) */
  title: string;
  text: string;
  icon: typeof Package;
  /** The tile behind the icon and the icon itself: one pair per function, so it is known at a glance */
  tone: [bg: string, fg: string];
  /** What it adds to the menu in the admin */
  menu: string;
  /** What it adds to the website; left out when it adds nothing there */
  site?: string;
  /** Where the work is done when it is on */
  open: { href: string; label: string };
  /** The page on the website it adds, for «Se på nettsiden» */
  view?: string;
}

/** «Slik fungerer det» på Funksjoner, for den som aldri har brukt funksjonen før */
export interface PluginGuide {
  /** «Slik kommer dere i gang», i rekkefølge, med siden i admin der det gjøres */
  steps: { text: string; href?: string }[];
  /** «Slik ser kundene det» */
  customers: string;
  /** «Godt å vite» */
  tips?: string[];
}

export interface PluginAdmin {
  id: PluginId;
  /** Menypunktene, i rekkefølgen de står i menyen */
  menu: AdminMenuItem[];
  /** Kortet på Funksjoner, for det bedriften slår på selv (`selfServe` i manifestet). Bare det plattformen gjør i dag. */
  card?: FunctionCard;
  /** Kortet med bransjens ord for det som står på prislisten, når det ikke er «Behandlinger» */
  namedCard?: (card: FunctionCard, services: string) => FunctionCard;
  /** Kortet på Funksjoner for det bedriften ber Tuli om (`onRequest` i manifestet); navnet og ikonet er menypunktets */
  request?: { text: string; tone: [bg: string, fg: string] };
  /** Kortet på Studio, etter booking, når den er på. Er den av, tilbys den der med teksten i `request`. */
  studio?: { text: string; fact: string };
  /** «Slik fungerer det», for plugins laget med SDK-en (Tulis egne står i funksjoner/guides.ts) */
  guide?: PluginGuide;
  /** Det som må være på plass før kundene kan bruke funksjonen; uten den trengs ikke mer enn å slå den på */
  ready?: (r: Readiness, ctx: ReadyContext) => ReadyItem[];
}

export const definePluginAdmin = (admin: PluginAdmin) => admin;
