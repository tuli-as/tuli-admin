// Siden ligger i nettbutikk-pluginen (src/plugins/shop/pages/site/kategorier/[slug]/page.tsx, docs/plugins.md fase 4). Next.js trenger filen her,
// og innstillingene må stå i den.
import Page, { generateMetadata as pageMetadata } from "@/plugins/shop/pages/site/kategorier/[slug]/page";
import { visitorMetadata, visitorPage } from "@/lib/tenant/visitors";

export default visitorPage(Page);
export const generateMetadata = visitorMetadata(pageMetadata);
