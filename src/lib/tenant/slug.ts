// The short name of a business: its id in the register and its address, <slug>.tuli.no. Pure
// code, no server, so the sign-up form and the tests can use it.

/** Names that are Tuli's own, or would be confusing as a business's address */
export const RESERVED_SLUGS = new Set([
  "app", "www", "admin", "api", "mail", "smtp", "imap", "pop", "ftp", "status", "hjelp", "help", "support", "stotte",
  "tuli", "tulitest", "plattform", "platform", "dashboard", "konto", "login", "logg-inn", "start", "demo", "test",
  "staging", "dev", "docs", "blogg", "blog", "cdn", "static", "assets", "media", "files", "ns1", "ns2", "autodiscover",
]);

export const SLUG_MIN = 3;
export const SLUG_MAX = 30;

/** «Linde Hudstudio AS» → «linde-hudstudio» */
export function slugFromName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(as|asa|ans|da|enk|sa|ba)\b\.?/g, " ")
    .replace(/æ/g, "ae")
    .replace(/ø/g, "o")
    .replace(/å/g, "a")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_MAX)
    .replace(/-+$/g, "");
}

/** Why the name cannot be used, or null when it can */
export function slugProblem(slug: string): string | null {
  if (slug.length < SLUG_MIN) return `Adressen må ha minst ${SLUG_MIN} tegn.`;
  if (slug.length > SLUG_MAX) return `Adressen kan ha høyst ${SLUG_MAX} tegn.`;
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return "Bruk bare små bokstaver a–z, tall og bindestrek, uten bindestrek først eller sist.";
  if (RESERVED_SLUGS.has(slug)) return "Den adressen er reservert. Velg en annen.";
  return null;
}
