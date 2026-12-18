import { CLOSED_PRIVACY } from "@/closed/privacy";
import type { PluginPrivacy } from "./define-privacy";

/** Det pluginene legger til i personvernerklæringen på nettsiden (docs/plugins.md). Egen fil, så tekstene ikke lastes i admin. */
export const PLUGIN_PRIVACY_TEXTS: readonly PluginPrivacy[] = CLOSED_PRIVACY;
