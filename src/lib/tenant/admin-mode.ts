/**
 * The admin as for a business that signed up itself: the menu with its overviews (Salg, Studio,
 * Markedsføring, Statistikk) and Oversikt (the functions), where functions are switched on and off. A
 * business set up by Tuli can have it too (settings.selfServeAdmin, Ryan 2026-11-24), and then
 * keeps the rest as Tuli set it up: its own keys, its own website (no builder), and it cannot delete
 * itself. Pure code.
 */
export type AdminMode = boolean | "admin";

type Who = { createdVia?: string; settings: { selfServeAdmin?: boolean; theme?: string } };

/**
 * How the website is edited in the admin: the builder with sections («standard») for a business that signed up
 * itself, and for one set up by Tuli that has the self-serve admin and the standard
 * template, or not at all (set up by Tuli otherwise: Tuli changes it).
 */
export function siteEditor(t: Who): "standard" | null {
  if (t.createdVia === "registrering") return "standard";
  return t.settings.selfServeAdmin === true && t.settings.theme === "standard" ? "standard" : null;
}

export const hasSelfServeAdmin = (t: { createdVia?: string; settings: { selfServeAdmin?: boolean } }) => t.createdVia === "registrering" || t.settings.selfServeAdmin === true;

/** For the menu: true = with the website in the builder, "admin" = the admin only, false = as before */
export const adminMode = (t: Who): AdminMode =>
  t.createdVia === "registrering" || siteEditor(t) ? true : t.settings.selfServeAdmin === true ? "admin" : false;
