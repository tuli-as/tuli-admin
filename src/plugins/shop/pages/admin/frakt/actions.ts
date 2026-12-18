"use server";

import { revalidatePath, updateTag } from "next/cache";
import { isTuliAdmin, requireAdmin } from "@/lib/auth/admin";
import { getTenant, tenantRowTag } from "@/lib/tenant/context";
import { updateTenantSettings } from "@/lib/tenant/registry";
import type { FormState } from "@/lib/form-state";

/**
 * Admin → Frakt: whether the customer chooses a pickup point in the cart (Ryan 2026-11-27).
 * Bring adds a charge for a chosen pickup point, so a business may switch the choice off.
 */
export async function setPickupChoice(formData: FormData): Promise<void> {
  if (!isTuliAdmin(await requireAdmin("/admin/frakt"))) return;
  const tenant = await getTenant();
  const on = formData.get("hentested") === "på";
  const { pickupChoice: _old, ...rest } = tenant.settings.shipping;
  void _old;
  await updateTenantSettings(tenant.id, { shipping: on ? rest : { ...rest, pickupChoice: false } });
  // The registry row and the cart pages, so the cart shows it at once
  updateTag(tenantRowTag(tenant.id));
  revalidatePath(`/sites/${tenant.id}`, "layout");
  revalidatePath("/admin/frakt");
}

/**
 * Admin → Frakt for a business that signed up itself (simulering 2026-11-28, K2): the shipping price, free
 * shipping over an amount, and whether customers may collect it themselves. Labels through Profrakt stay
 * Tuli's to set up; without them the business marks the order sent with the tracking number.
 */
export async function saveShippingPrice(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin("/admin/frakt");
  const tenant = await getTenant();
  if (!isTuliAdmin(admin) && tenant.createdVia !== "registrering") return { error: "Frakten til denne bedriften settes opp av Tuli." };
  const kr = (key: string) => {
    const raw = String(formData.get(key) ?? "").replace(/\s|kr/gi, "").replace(",", ".");
    return raw === "" ? null : Number(raw);
  };
  const cost = kr("cost");
  const free = kr("freeThreshold");
  if (cost === null || !Number.isInteger(cost) || cost < 0 || cost > 2000) return { error: "Skriv fraktprisen i hele kroner, mellom 0 og 2000." };
  if (free !== null && (!Number.isInteger(free) || free < 1 || free > 100000)) return { error: "Gratis frakt over: hele kroner, eller tomt for aldri." };
  const pickup = formData.get("pickup") === "på";
  const pickupLabel = String(formData.get("pickupLabel") ?? "").trim().slice(0, 60);
  if (pickup && !pickupLabel) return { error: "Skriv hva hentingen heter i handlekurven, for eksempel «Hent i butikken»." };
  await updateTenantSettings(tenant.id, {
    shipping: { ...tenant.settings.shipping, cost, freeThreshold: free, pickupInCart: pickup || undefined, pickupLabel: pickup ? pickupLabel : tenant.settings.shipping.pickupLabel, setAt: new Date().toISOString() },
  });
  updateTag(tenantRowTag(tenant.id));
  revalidatePath(`/sites/${tenant.id}`, "layout");
  revalidatePath("/admin", "layout");
  return { ok: "Lagret. Handlekurven viser den nye frakten." };
}
