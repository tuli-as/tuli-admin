import type { PluginId } from "./registry";

/**
 * Det en av Tulis egne plugins legger til i personvernerklæringen på nettsiden mens den er på, når ett punkt (`privacy` i
 * manifestet) ikke er nok: en plugin med opplysninger loven har egne regler for.
 */
export interface PluginPrivacy {
  id: PluginId;
  /** Punktet under «Hvilke opplysninger samler vi inn?» */
  collected: { title: string; text: string };
  /** Punktet under «Formål med behandlingen» */
  purpose: string;
  /** Avsnittet under «Rettslig grunnlag» */
  legal: string;
  /** Et eget avsnitt med punkter, før «Deling av opplysninger» */
  section: { title: string; points: readonly string[] };
  /** Punktet under «Deling av opplysninger» */
  sharing: string;
  /** Punktet under «Dine rettigheter» */
  rights: string;
}
