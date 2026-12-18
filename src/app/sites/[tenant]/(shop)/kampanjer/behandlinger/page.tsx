// Siden ligger i kampanjer-pluginen (src/plugins/campaigns/pages/site/kampanjer/behandlinger/page.tsx, docs/plugins.md fase 4). Next.js trenger filen her,
// og innstillingene må stå i den.
import Page, { generateMetadata as pageMetadata } from "@/plugins/campaigns/pages/site/kampanjer/behandlinger/page";
import { visitorMetadata, visitorPage } from "@/lib/tenant/visitors";

export default visitorPage(Page);
export const generateMetadata = visitorMetadata(pageMetadata);
export const revalidate = 300;
