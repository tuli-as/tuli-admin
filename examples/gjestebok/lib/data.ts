import "server-only";
import { count, desc, eq } from "drizzle-orm";
import { db } from "@tuli/plugin-sdk/db";
import { hilsener } from "../drizzle/schema";

// db() er databasen til bedriften siden gjelder, så spørringene trenger ikke å vite hvilken bedrift det er.

/** Så mange kan vente på godkjenning om gangen: skjemaet er åpent for alle, og skal ikke kunne fylle databasen */
const MAKS_VENTER = 200;

export const alle = () => db().select().from(hilsener).orderBy(hilsener.godkjent, desc(hilsener.createdAt)).limit(300);
export const godkjente = (antall: number) => db().select().from(hilsener).where(eq(hilsener.godkjent, true)).orderBy(desc(hilsener.createdAt)).limit(antall);

export async function venter(): Promise<number> {
  const [row] = await db().select({ n: count() }).from(hilsener).where(eq(hilsener.godkjent, false));
  return row.n;
}

/** Lagrer en hilsen som venter på godkjenning. False når for mange venter. */
export async function skriv(navn: string, tekst: string): Promise<boolean> {
  if ((await venter()) >= MAKS_VENTER) return false;
  await db().insert(hilsener).values({ navn, tekst });
  return true;
}

export const godkjenn = (id: number) => db().update(hilsener).set({ godkjent: true }).where(eq(hilsener.id, id));
export const slett = (id: number) => db().delete(hilsener).where(eq(hilsener.id, id));
