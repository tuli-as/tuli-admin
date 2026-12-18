// Siden ligger i kampanjer-pluginen (src/plugins/campaigns/pages/site/kampanjer/page.tsx, docs/plugins.md fase 4). Next.js trenger filen her,
// og innstillingene må stå i den.
import Page from "@/plugins/campaigns/pages/site/kampanjer/page";
import { visitorPage } from "@/lib/tenant/visitors";

export { metadata } from "@/plugins/campaigns/pages/site/kampanjer/page";
export default visitorPage(Page);
