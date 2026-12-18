import type { Area } from "@/lib/auth/roles";
import type { TenantModules } from "@/lib/tenant/types";
import type { PluginPushKind } from "@/plugins/define";
import { PLUGINS } from "@/plugins/registry";

// The kinds of push notifications in the Tuli app (docs/mobilapp.md), and who may get them: the
// same areas as in the admin (src/lib/auth/roles.ts), so an employee without Salg gets no orders,
// and only the kinds of the functions the business has turned on (a hairdresser without courses
// sees no course sign-ups). Each person can turn a kind off on their phone (app_enheter.varsler_av).
// New kinds need no new app version: the list and the texts come from here (Ryan 2026-11-30).
//
// channel: the Android channel (made by the app, mobil/src/push.ts), so a person can silence the
// reports and keep the sales. Pure code.

export type PushChannel = "salg" | "timer" | "kunder" | "rapporter" | "drift";
type Module = keyof TenantModules;

// The kinds that need no function: new customers and the reports. A function's own kinds are in its manifest
// (`push` in src/plugins/<id>/plugin.ts), and `order` puts them all in one list, as the app shows it.
const CORE_PUSH_KINDS = [
  { id: "kunde", label: "Nye kunder og medlemmer", area: "kunder", channel: "kunder", order: 10, drift: "bedrift-kunde" },
  { id: "kveld", label: "Kveldsrapport: salg og besøk i dag", area: "statistikk", channel: "rapporter", order: 11 },
  { id: "uke", label: "Ukesrapport på mandager", area: "statistikk", channel: "rapporter", order: 12 },
  { id: "maned", label: "Månedsrapport", area: "statistikk", channel: "rapporter", order: 13 },
  { id: "rekord", label: "Rekorddager", area: "statistikk", channel: "rapporter", order: 14 },
] as const satisfies readonly PluginPushKind[];

type PluginKind = Extract<(typeof PLUGINS)[number], { push: readonly unknown[] }>["push"][number];
type AnyKind = PluginKind | (typeof CORE_PUSH_KINDS)[number];

export interface AdminPushKindInfo {
  id: AdminPushKind;
  label: string;
  area: Area;
  /** The function it belongs to, or null for the kinds every business has */
  module: Module | null;
  channel: PushChannel;
}

const ALL: { kind: AnyKind; module: Module | null }[] = [
  ...PLUGINS.flatMap((p) => ("push" in p ? p.push.map((kind) => ({ kind: kind as AnyKind, module: p.id as Module })) : [])),
  ...CORE_PUSH_KINDS.map((kind) => ({ kind: kind as AnyKind, module: null })),
].sort((a, b) => a.kind.order - b.kind.order);

export const ADMIN_PUSH_KINDS: readonly AdminPushKindInfo[] = ALL.map(({ kind, module }) => ({ id: kind.id, label: kind.label, area: kind.area, module, channel: kind.channel }));

export const DRIFT_PUSH_KINDS = [
  { id: "henvendelse", label: "Chatten og henvendelser på tuli.no" },
  { id: "registrering", label: "Nye registreringer" },
  { id: "modul", label: "Ønsker om funksjoner" },
  // The businesses' own notifications, also to drift, with the business's name (Ryan 2026-11-30)
  { id: "bedrift-salg", label: "Salg hos bedriftene: ordrer og gavekort" },
  { id: "bedrift-bestilling", label: "Bestillinger hos bedriftene: timer og kurs" },
  { id: "bedrift-kunde", label: "Nye kunder hos bedriftene" },
] as const;

export type AdminPushKind = AnyKind["id"];
export type DriftPushKind = (typeof DRIFT_PUSH_KINDS)[number]["id"];

export const ADMIN_KIND_IDS: readonly string[] = ADMIN_PUSH_KINDS.map((k) => k.id);
export const DRIFT_KIND_IDS: readonly string[] = DRIFT_PUSH_KINDS.map((k) => k.id);

const kindOf = (kind: AdminPushKind) => ADMIN_PUSH_KINDS.find((k) => k.id === kind)!;
export const areaOfKind = (kind: AdminPushKind): Area => kindOf(kind).area;
export const channelOfKind = (kind: AdminPushKind): PushChannel => kindOf(kind).channel;

/** The kinds a business has: those of its functions, and those that need none */
export const kindsForModules = (modules: TenantModules) => ADMIN_PUSH_KINDS.filter((k) => k.module === null || Boolean(modules[k.module]));

/**
 * How much a notification may interrupt (iOS, Expo's interruptionLevel). «time-sensitive» comes
 * through Focus and Scheduled Summary: only for what the business must act on soon (a cancelled time
 * within a day, a new time within three hours). The reports are «passive»: in the list, without
 * lighting the screen.
 */
export type PushUrgency = "active" | "time-sensitive" | "passive";

/** A time that starts within `hours`: the business must know now */
export const urgencyForTime = (startsAt: Date, hours: number, now = Date.now()): PushUrgency =>
  startsAt.getTime() > now && startsAt.getTime() - now <= hours * 3_600_000 ? "time-sensitive" : "active";

/** The drift kind a business's notification is also sent as, or null (the reports and the reminders are the business's own) */
export function driftKindOf(kind: AdminPushKind): DriftPushKind | null {
  const found = ALL.find((k) => k.kind.id === kind)?.kind;
  return found && "drift" in found ? found.drift : null;
}
