// Seksjonene og lenkene pluginen legger til på nettsiden (src/plugins/<id>/site.ts). Ren kode.
import type { WithId } from "@/plugins/access";
import type { PluginSite } from "@/plugins/define-site";

/** Gir tilbake det samme, med navnene på seksjonene som typer */
export const definePluginSite = <const S extends WithId<PluginSite>>(site: S) => site;
export type { PluginBlock, PluginSite } from "@/plugins/define-site";
