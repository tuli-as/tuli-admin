import { HAS_SUBSCRIPTION } from "@/lib/live/rules";
import { STARTER } from "@/lib/tenant/industry";
import type { TenantModules, TenantSettings } from "@/lib/tenant/types";
import type { StartStep } from "@/plugins/define-server";
import { PAID_ONLINE } from "@/plugins/registry";

// The steps in «Kom i gang» (GettingStarted.tsx), without the database: the core's own steps around the
// ones the plugins add (`start` in src/plugins/<id>/server.ts), so they can be tested.

export interface StartTenant {
  modules: TenantModules;
  settings: TenantSettings;
  orgNumber?: string | null;
  sitePublished: boolean;
}

/** Functions the customers pay for online, so card payment is a step (courses are paid when signing up, docs/kurs.md) */
const PAID = PAID_ONLINE.map(([id]) => id);

export function startSteps(tenant: StartTenant, pluginSteps: StartStep[]): StartStep[] {
  const s = tenant.settings;
  const takesPayment = PAID.some((id) => tenant.modules[id]);
  return [
    // The logo is under Bedriften min (Ryan 2026-11-29); the colour a new site starts with (STARTER) is not one the owner chose
    { done: Boolean(s.brand?.logo || (s.brand?.themeColor && (!s.industry || s.brand.themeColor !== STARTER[s.industry].color))), label: "Legg inn logoen", href: "/admin/bedriften#logo" },
    { done: Boolean(s.content?.hero?.title), label: "Skriv teksten på forsiden", href: "/admin/nettside/rediger#forsiden" },
    { done: Boolean(s.phone && s.address), label: "Legg inn telefon, adresse og åpningstider", href: "/admin/bedriften#kontakt" },
    // The plugins' steps: the shop's goods and shipping, booking, the first course
    ...pluginSteps,
    ...(tenant.orgNumber ? [] : [{ done: false, label: "Legg inn organisasjonsnummeret når dere har det", href: "/admin/bedriften#org" }]),
    // Going live first: payment needs it (src/lib/live, simulering 2026-11-28)
    { done: tenant.sitePublished, label: HAS_SUBSCRIPTION ? "Gå live og publiser nettsiden" : "Publiser nettsiden", href: "/admin/nettside" },
    ...(takesPayment ? [{ done: Boolean(s.stripeConnect?.active), label: "Koble til betaling med kort", href: "/admin/betaling" }] : []),
  ];
}
