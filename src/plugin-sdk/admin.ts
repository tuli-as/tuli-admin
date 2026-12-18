// Det pluginen legger til i adminpanelet (src/plugins/<id>/admin.ts). Leses også i nettleseren: ingen data her.
import type { WithId } from "@/plugins/access";
import type { PluginAdmin } from "@/plugins/define-admin";

export const definePluginAdmin = (admin: WithId<PluginAdmin>) => admin as PluginAdmin;
export { type AdminMenuItem, type FunctionCard, type PluginAdmin, type PluginGuide } from "@/plugins/define-admin";
export { live, payment, some, type Readiness, type ReadyContext, type ReadyItem } from "@/plugins/ready";
