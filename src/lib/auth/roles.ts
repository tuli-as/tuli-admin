// Roles in the admin (Ryan 2026-11-29): what a person does in the business, and so what they may open.
// Each part of the admin belongs to an area; a role has a set of areas, and a person can have some of
// them taken away (or given) one by one under Tilganger. Pure code: the proxy, the pages, the server
// actions and the menu use the same rules.

import { CLOSED_AREAS } from "@/closed/areas";
import { HAS_SUBSCRIPTION } from "@/lib/live/rules";
import { PLUGIN_AREAS, PLUGIN_ROUTES } from "@/plugins/registry";
import type { ClosedArea } from "./define-area";

/** The platform's own areas. A function with an area for itself has it in src/closed/areas.ts. */
const CORE_AREAS = [
  { id: "nettside", label: "Nettside", text: "Redigereren, sidene og bloggen", paths: ["/admin/nettside", "/admin/sider", "/admin/blogg", "/admin/garden"] },
  { id: "salg", label: "Salg", text: "Produkter, ordrer, frakt, rabattkoder og gavekort", paths: ["/admin/butikk", "/admin/produkter", "/admin/ordrer", "/admin/frakt", "/admin/rabattkoder", "/admin/gavekort"] },
  { id: "timer", label: "Timer og kurs", text: "Timebestilling, tjenestene og kursene", paths: ["/admin/booking", "/admin/behandlinger", "/admin/kurs", "/admin/studio"] },
  { id: "kunder", label: "Kunder og markedsføring", text: "Kundene, bonus, nyhetsbrev og kampanjer", paths: ["/admin/markedsforing", "/admin/kunder", "/admin/bonus", "/admin/nyhetsbrev", "/admin/kampanjer"] },
  { id: "statistikk", label: "Statistikk", text: "Tallene og MVA-rapporten", paths: ["/admin/statistikk", "/admin/rapport"] },
  { id: "innstillinger", label: "Innstillinger", text: HAS_SUBSCRIPTION ? "Bedriften min, betaling, funksjonene og å gå live" : "Bedriften min, betaling og funksjonene", paths: ["/admin/innstillinger", "/admin/bedriften", "/admin/betaling", "/admin/funksjoner/alle", "/admin/ga-live"] },
  { id: "tilganger", label: "Tilganger", text: "Hvem som har tilgang, og hva de kan", paths: ["/admin/tilganger"] },
  // What only an owner may do: the subscription where there is one, and deleting the business (konto/actions.ts)
  HAS_SUBSCRIPTION
    ? { id: "abonnement", label: "Abonnement", text: "Abonnementet hos Tuli, og å slette bedriften", paths: ["/admin/abonnement"] }
    : { id: "abonnement", label: "Eier", text: "Å slette bedriften", paths: ["/admin/abonnement"] },
] as const;

export type CoreArea = (typeof CORE_AREAS)[number]["id"];
export type Area = CoreArea | (typeof CLOSED_AREAS)[number]["id"];

/** The areas that belong to one function alone, read as ClosedArea: for what only some of them have */
const OWN_AREAS: readonly (ClosedArea & { id: Area })[] = CLOSED_AREAS;

/** All the areas, each function's own right after the one it belongs with */
export const AREAS: readonly { id: Area; label: string; text: string; paths: readonly string[] }[] = CORE_AREAS.flatMap((a) => [
  a,
  ...OWN_AREAS.filter((x) => x.after === a.id).map(({ id, label, text, paths }) => ({ id, label, text, paths })),
]);
export const AREA_IDS = AREAS.map((a) => a.id) as Area[];

export const ROLES = [
  { id: "eier", label: "Eier", text: `Alt, også ${HAS_SUBSCRIPTION ? "abonnementet og " : ""}å slette bedriften. Settes opp ved registreringen.`, areas: AREA_IDS },
  { id: "admin", label: "Administrator", text: HAS_SUBSCRIPTION ? "Alt unntatt abonnementet." : "Alt unntatt å slette bedriften.", areas: AREA_IDS.filter((a) => a !== "abonnement") },
  // The functions' own areas (`staff`) are in the areas, but not in the text: they are not offered to everyone (simulering 2026-11-29)
  { id: "ansatt", label: "Ansatt", text: "Den daglige driften: salg, timer og kurs. Ikke tall, innstillinger eller tilganger.", areas: AREA_IDS.filter((a) => a === "salg" || a === "timer" || OWN_AREAS.some((x) => x.id === a && x.staff)) },
  { id: "nettside", label: "Nettside og design", text: "For en designer eller utvikler: bare nettsiden.", areas: ["nettside"] as Area[] },
  { id: "regnskap", label: "Regnskap", text: "For regnskapsføreren: statistikken og MVA-rapporten.", areas: ["statistikk"] as Area[] },
] as const;

export type Role = (typeof ROLES)[number]["id"];

/**
 * The areas Tilganger shows for a business (simulering 2026-11-29: a hairdresser saw «Kasse» and
 * «Journal»): a function's own area only where the business has the function or can ask for it
 * (hasOrCanAsk in src/lib/tenant/industry.ts). Only what is shown: what a role opens is unchanged.
 */
export function shownAreas(has: (plugin: string) => boolean): Area[] {
  return AREA_IDS.filter((a) => OWN_AREAS.every((x) => x.id !== a || has(x.plugin)));
}
/** The roles that can be given under Tilganger (Eier comes from the sign-up, ADMIN_EMAILS) */
export const GIVEN_ROLES = ROLES.filter((r) => r.id !== "eier");

export const isRole = (x: unknown): x is Role => typeof x === "string" && ROLES.some((r) => r.id === x);
export const roleOf = (id: Role) => ROLES.find((r) => r.id === id)!;

/** What a person may open: their own areas if they have been set, else the role's */
export function areasFor(role: Role, own?: readonly string[] | null): Area[] {
  if (role === "eier") return AREA_IDS;
  const base = own?.length ? own.filter((a): a is Area => (AREA_IDS as string[]).includes(a)) : [...roleOf(role).areas];
  // Only an owner has the subscription and can delete the business
  return base.filter((a) => a !== "abonnement");
}

const under = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

/**
 * The area an admin address belongs to, or null when it is open to everyone with access: Hjem, Oversikt
 * and its guides, Min konto, and what every page uses (search, notifications, images)
 */
export function areaForPath(path: string): Area | null {
  for (const a of AREAS) if (a.paths.some((p) => under(path, p))) return a.id;
  // A plugin's own pages that are not in the list above follow its area (docs/plugins.md, phase 6)
  for (const [route, plugin] of PLUGIN_ROUTES) if (route.startsWith("/admin/") && under(path, route)) return PLUGIN_AREAS[plugin] ?? null;
  return null;
}

/** The area of each function (`area` in its manifest), so a page that shows data from several (Hjem) shows only the person's */
const MODULE_AREAS: Partial<Record<string, Area>> = PLUGIN_AREAS;

/** The functions that are on, without those the person's areas do not open */
export function modulesFor<M extends object>(modules: M, areas: readonly Area[]): M {
  return Object.fromEntries(Object.entries(modules).filter(([m]) => !MODULE_AREAS[m] || areas.includes(MODULE_AREAS[m]))) as M;
}

/** Whether these areas open the address */
export const canOpen = (path: string, areas: readonly Area[]) => {
  const area = areaForPath(path);
  return area === null || areas.includes(area);
};
