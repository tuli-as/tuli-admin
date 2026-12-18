import { z } from "zod";
import type { KeyCaller } from "@/lib/api/keys";
import type { Gated, Scope } from "@/lib/api/scopes";
import { formatMinutes, osloParts, osloToUtc, parseTime } from "@/lib/booking/time";
import type { PluginId } from "./registry";

// Verktøyene en plugin gir en AI-assistent (MCP, docs/mcp.md) og senere API-et (docs/plugins.md, fase 6), i
// src/plugins/<id>/tools.ts. Et verktøy vises bare når pluginen er på og nøkkelen har tilgangen det trenger, og
// tilgangen må stå i pluginens manifest (`scopes`). Verktøyet kaller de samme funksjonene som admin, og har ingen
// egne regler utover det en assistent ikke får: ingen betaling eller refusjon, ingenting fra journalen eller
// kassen, og ingen fritekst fra kundene (den kan inneholde helseopplysninger). `caller.health` sier at bedriften
// er en helsebedrift: da tas navnene på kundene ut. `ider` går i loggen, og er bare id-er, aldri navn eller koder.

export type OpResult = { ok: true; data: unknown; ider?: Record<string, number | string> } | { ok: false; error: string; ider?: Record<string, number | string> };

export interface Operation<S extends z.ZodRawShape = z.ZodRawShape> extends Gated {
  name: string;
  title: string;
  description: string;
  input: S;
  /** Changes something (bestill, flytt, avbestill) */
  changes: boolean;
  /** Cannot be undone by the assistant (avbestill) */
  destructive?: boolean;
  run: (args: z.infer<z.ZodObject<S>>, caller: KeyCaller) => Promise<OpResult>;
}

/** Et verktøy med feltene sine som typer i `run` */
export const op = <S extends z.ZodRawShape>(o: Operation<S>) => o as unknown as Operation;

/** Et verktøy fra en plugin: tilgangen må være satt, og funksjonen følger av pluginen (src/plugins/tools.ts) */
export type PluginTool = Omit<Operation, "modules" | "scope"> & { scope: Scope };

export const tool = <S extends z.ZodRawShape>(o: Omit<Operation<S>, "modules" | "scope"> & { scope: Scope }) => o as unknown as PluginTool;

export interface PluginTools {
  id: PluginId;
  tools: PluginTool[];
}

export const definePluginTools = (tools: PluginTools) => tools;

// --- Hjelpere for feltene og svarene ---

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const dato = z.string().regex(DATE, "Dato som ÅÅÅÅ-MM-DD");
export const today = () => osloParts(new Date()).date;
export const kr = (ore: number) => Math.round(ore) / 100;
export const fail = (error: string, ider?: OpResult["ider"]): OpResult => ({ ok: false, error, ider });

/** A time as the assistant sees it: Oslo date and clock, and the instant with its offset */
export function when(instant: Date) {
  const { date, minutes } = osloParts(instant);
  return { dato: date, klokkeslett: formatMinutes(minutes), iso: instant.toISOString() };
}

/** Oslo date and «HH:MM» to an instant, or an error text */
export function startOf(date: string, time: string): Date | string {
  const minutes = parseTime(time);
  if (minutes === null) return "Klokkeslett som TT:MM, for eksempel 10:30.";
  const start = osloToUtc(date, minutes);
  if (osloParts(start).minutes !== minutes) return "Det klokkeslettet finnes ikke den dagen (sommertid).";
  return start;
}
