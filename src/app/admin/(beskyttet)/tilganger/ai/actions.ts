"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { createKey, revokeKey } from "@/lib/api/keys";

// Admin → Tilganger → AI og API: keys for AI assistants (docs/mcp.md). Only those whose role opens
// Tilganger; a key never gets more than its maker has (src/lib/api/keys.ts).

export interface KeyFormState {
  error?: string;
  /** The new key, shown once */
  key?: string;
  navn?: string;
}

const AREA = "/admin/tilganger/ai";

export async function createKeyAction(_prev: KeyFormState, formData: FormData): Promise<KeyFormState> {
  const admin = await requireAdmin(AREA);
  const navn = String(formData.get("navn") ?? "").trim().slice(0, 80);
  if (!navn) return { error: "Gi nøkkelen et navn, for eksempel «Claude på kontoret»." };
  const result = await createKey({ navn, tilganger: formData.getAll("tilgang").map(String), lagetAv: admin.email });
  if ("error" in result) return { error: result.error };
  revalidatePath(AREA);
  return { key: result.key, navn };
}

export async function revokeKeyAction(formData: FormData): Promise<void> {
  await requireAdmin(AREA);
  const id = String(formData.get("id") ?? "");
  if (/^[0-9a-f-]{36}$/i.test(id)) await revokeKey(id);
  revalidatePath(AREA);
}
