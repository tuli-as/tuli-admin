// Pure rules for a business's organisation number and its name as Enhetsregisteret writes it. No server or database.

const ORG_WEIGHTS = [3, 2, 7, 6, 5, 4, 3, 2];

/** A Norwegian organisation number with a valid check digit (mod 11) */
export function validOrgNumber(value: string): string | null {
  const v = value.replace(/\s/g, "");
  if (!/^\d{9}$/.test(v)) return null;
  const sum = ORG_WEIGHTS.reduce((s, w, i) => s + w * Number(v[i]), 0);
  const rest = sum % 11;
  const check = rest === 0 ? 0 : 11 - rest;
  return check === 10 || check !== Number(v[8]) ? null : v;
}

const KEEP_UPPER = new Set(["AS", "ASA", "ANS", "DA", "ENK", "SA", "BA", "NUF", "KS", "IKS"]);

/** «TULI TECHNOLOGIES AS» → «Tuli Technologies AS» */
export function companyName(registered: string): string {
  return registered
    .trim()
    .split(/(\s+|-)/)
    .map((w) => (KEEP_UPPER.has(w) ? w : w.length ? w[0].toLocaleUpperCase("nb") + w.slice(1).toLocaleLowerCase("nb") : w))
    .join("");
}
