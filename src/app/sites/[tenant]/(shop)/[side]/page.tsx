// Siden ligger i pluginen for egne sider (src/plugins/pages/pages/site/side/page.tsx, docs/plugins.md fase 4). Next.js trenger filen her,
// og innstillingene må stå i den.
import Page, { generateMetadata as pageMetadata } from "@/plugins/pages/pages/site/side/page";
import { visitorMetadata, visitorPage } from "@/lib/tenant/visitors";

export { generateStaticParams } from "@/plugins/pages/pages/site/side/page";
export default visitorPage(Page);
export const generateMetadata = visitorMetadata(pageMetadata);
