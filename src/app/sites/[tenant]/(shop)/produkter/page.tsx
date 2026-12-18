// Siden ligger i nettbutikk-pluginen (src/plugins/shop/pages/site/produkter/page.tsx, docs/plugins.md fase 4). Next.js trenger filen her,
// og innstillingene må stå i den.
import Page, { generateMetadata as pageMetadata } from "@/plugins/shop/pages/site/produkter/page";
import { visitorMetadata, visitorPage } from "@/lib/tenant/visitors";

export default visitorPage(Page);
export const generateMetadata = visitorMetadata(pageMetadata);
// Reads the address (?…). Said outright, so it also works when no business was built ahead of time (src/lib/tenant/prebuild.ts)
export const dynamic = "force-dynamic";
