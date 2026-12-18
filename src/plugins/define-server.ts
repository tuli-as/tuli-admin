import type { Package } from "lucide-react";
import type { Attention } from "@/components/admin/page-kit";
import type { TenantSettings } from "@/lib/tenant/types";
import type { Varsel } from "@/lib/varsler/types";
import type { PluginId } from "./registry";

// Det en plugin legger til i adminpanelet som trenger bedriftens egne data (docs/plugins.md, fase 2), i
// src/plugins/<id>/server.ts: stegene i «Kom i gang», kortene på Oversikt, varslene og datasøket øverst i admin. Egen fil,
// fordi den leser databasen og bare kan brukes på serveren (admin.ts leses også av menyen i nettleseren).
// Tallene hentes med en egen funksjon (`count`), så det som vises, kan testes uten database.

/** A step in «Kom i gang» (GettingStarted.tsx) */
export interface StartStep {
  done: boolean;
  label: string;
  href: string;
}

/** The fourth card on Oversikt: what is waiting today (orders to send, today's appointments) */
export interface WaitingCard {
  label: string;
  n: number;
  note: string;
  href: string;
}

/** One hit in the business's own data, in the search at the top of the admin (sok-actions.ts) */
export interface DataHit {
  group: string;
  label: string;
  hint?: string;
  href: string;
}

/** A card on Admin → Salg: opens its page, with one real fact and perhaps a quick action */
export interface SalesCard {
  href: string;
  icon: typeof Package;
  tone: [string, string];
  title: string;
  text: string;
  fact: string;
  attention?: boolean;
  action?: { href: string; label: string };
}

export interface PluginServer {
  id: PluginId;
  /** Steg i «Kom i gang» for en bedrift som har registrert seg selv, etter logoen, forsiden og kontaktinfoen */
  start?: {
    /** Det stegene trenger fra databasen, hentet bare når pluginen er på */
    count?: () => Promise<number>;
    steps: (n: number, settings: TenantSettings) => StartStep[];
  };
  /** Oversikt (admin page.tsx) */
  home?: {
    /** «Trenger deg nå»: bare det som er over 0 vises */
    attention?: () => Promise<Attention[]>;
    /** Det fjerde kortet; den med lavest `order` av pluginene som er på, vises */
    waiting?: { order: number; count: () => Promise<number>; card: (n: number) => WaitingCard };
    /** Kortet med dagens salg, med navnet på det som selges; den med lavest `order` vises */
    ordersToday?: { order: number; label: string; href: string };
  };
  /** Admin → Salg: kortene, og navnet i setningen øverst («Varene, ordrene og kassen, på ett sted.») */
  salesPage?: { name: string; cards: () => Promise<SalesCard[]> };
  /** Varslene i admin (bjella): det som har skjedd siden `since`, høyst VARSEL_PER_SLAG av hver slag (fase 3) */
  varsler?: (since: Date) => Promise<Varsel[]>;
  /** Datasøket øverst i admin: noen treff i bedriftens egne data. `like` er søket klart for ILIKE, `number` et ordrenummer. */
  search?: (q: { like: string; number: number | null }) => Promise<DataHit[]>;
}

export const definePluginServer = (server: PluginServer) => server;

/** Kroner fra øre, for treffene i søket */
export const kr = (ore: number) => `${Math.round(ore / 100).toLocaleString("nb-NO")} kr`;
