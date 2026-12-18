"use server";

import { customerGate, pluginIsOn } from "@tuli/plugin-sdk/server";
import { pushToTeam } from "@tuli/plugin-sdk/push";
import type { FormState } from "@tuli/plugin-sdk/ui";
import { skriv } from "../../lib/data";

const felt = (formData: FormData, navn: string, maks: number) => String(formData.get(navn) ?? "").trim().slice(0, maks);

export async function skrivAction(_prev: FormState, formData: FormData): Promise<FormState> {
  // Handlingen kan kalles uten siden, så den sjekker selv at pluginen er på og at nettsiden er åpen
  if (!(await pluginIsOn("gjestebok"))) return { error: "Gjesteboken er ikke åpen." };
  const stengt = await customerGate();
  if (stengt) return { error: stengt };
  const navn = felt(formData, "navn", 80);
  const tekst = felt(formData, "tekst", 500);
  if (!navn || !tekst) return { error: "Skriv navnet ditt og en hilsen." };
  if (!(await skriv(navn, tekst))) return { error: "Gjesteboken tar ikke imot flere hilsener akkurat nå." };
  // Vises på en låst telefon: aldri navnet eller teksten
  await pushToTeam("gjestebok", { body: "Ny hilsen i gjesteboken", href: "/admin/gjestebok" });
  return { ok: "Takk! Hilsenen vises når den er godkjent." };
}
