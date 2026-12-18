// Siden ligger i kundeklubb-pluginen (src/plugins/club/pages/site/kundeklubb/page.tsx, docs/plugins.md fase 4). Next.js trenger filen her,
// og innstillingene må stå i den.
import Page, { generateMetadata as pageMetadata } from "@/plugins/club/pages/site/kundeklubb/page";
import { visitorMetadata, visitorPage } from "@/lib/tenant/visitors";

export default visitorPage(Page);
export const generateMetadata = visitorMetadata(pageMetadata);
export const dynamic = "force-dynamic";
