import "server-only";
import { eq, or, sql } from "drizzle-orm";
import { tenants } from "@/db/platform-schema";
import { companyName, validOrgNumber } from "./org-number";
import { platformDb } from "./registry";

// A business in Enhetsregisteret (the Norwegian register of businesses), by its organisation number: for a business that
// adds the number under Bedriften min (src/lib/tenant/self-serve.ts), and for the sign-up (src/lib/signup/signup.ts).

export interface Company {
  /** Empty when the business has no organisation number yet */
  orgNumber: string;
  name: string;
  address: string;
  form: string;
}

/** The business from Enhetsregisteret, or why it cannot be used: not there, not active, or here already */
export async function companyFromRegister(input: string): Promise<{ error: string } | { company: Company }> {
  const orgNumber = validOrgNumber(input);
  if (!orgNumber) return { error: "Organisasjonsnummeret stemmer ikke. Det har ni siffer." };
  let res: Response;
  try {
    res = await fetch(`https://data.brreg.no/enhetsregisteret/api/enheter/${orgNumber}`, { headers: { Accept: "application/json" }, cache: "no-store" });
  } catch {
    return { error: "Fikk ikke svar fra Enhetsregisteret. Prøv igjen om litt." };
  }
  if (res.status === 404 || res.status === 410) return { error: "Fant ikke organisasjonsnummeret i Enhetsregisteret." };
  if (!res.ok) return { error: "Fikk ikke svar fra Enhetsregisteret. Prøv igjen om litt." };
  const e = (await res.json()) as {
    navn: string;
    konkurs?: boolean;
    underAvvikling?: boolean;
    underTvangsavviklingEllerTvangsopplosning?: boolean;
    slettedato?: string | null;
    forretningsadresse?: { adresse?: string[]; postnummer?: string; poststed?: string };
    postadresse?: { adresse?: string[]; postnummer?: string; poststed?: string };
    organisasjonsform?: { beskrivelse?: string };
  };
  if (e.slettedato || e.konkurs || e.underAvvikling || e.underTvangsavviklingEllerTvangsopplosning) return { error: "Bedriften er ikke aktiv i Enhetsregisteret." };
  const db = platformDb();
  // Businesses set up by Tuli have the number only in their settings, often with spaces. Not \D: the backslash is lost
  // in the template, and the spaces stayed
  const [taken] = await db
    .select({ id: tenants.id })
    .from(tenants)
    .where(or(eq(tenants.orgNumber, orgNumber), sql`regexp_replace(${tenants.settings} ->> 'orgNumber', '[^0-9]', '', 'g') = ${orgNumber}`));
  if (taken) return { error: "Bedriften har allerede en konto hos Tuli. Logg inn i admin, eller ta kontakt med Tuli." };
  const a = e.forretningsadresse ?? e.postadresse;
  const place = a ? [a.postnummer, a.poststed ? companyName(a.poststed) : ""].filter(Boolean).join(" ") : "";
  const address = a ? [(a.adresse ?? []).filter(Boolean).join(", "), place].filter(Boolean).join(", ") : "";
  return { company: { orgNumber, name: companyName(e.navn), address, form: e.organisasjonsform?.beskrivelse ?? "" } };
}
