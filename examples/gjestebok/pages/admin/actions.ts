"use server";

import { requireAdmin, revalidateSitePath } from "@tuli/plugin-sdk/server";
import { godkjenn, slett } from "../../lib/data";

// En server action er en åpen adresse: hver av dem starter med requireAdmin og adressen den hører til.

function oppdater() {
  revalidateSitePath("/");
  revalidateSitePath("/gjestebok");
  revalidateSitePath("/admin/gjestebok");
}

export async function godkjennAction(formData: FormData): Promise<void> {
  await requireAdmin("/admin/gjestebok");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return;
  await godkjenn(id);
  oppdater();
}

export async function slettAction(formData: FormData): Promise<void> {
  await requireAdmin("/admin/gjestebok");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return;
  await slett(id);
  oppdater();
}
