// Siden ligger i nettbutikk-pluginen (src/plugins/shop/pages/site/produkter/[slug]/page.tsx, docs/plugins.md fase 4). Next.js trenger filen her,
// og innstillingene må stå i den.
import Page, { generateMetadata as pageMetadata } from "@/plugins/shop/pages/site/produkter/[slug]/page";
import { visitorMetadata, visitorPage } from "@/lib/tenant/visitors";

export { generateStaticParams } from "@/plugins/shop/pages/site/produkter/[slug]/page";
export default visitorPage(Page);
export const generateMetadata = visitorMetadata(pageMetadata);
export const revalidate = 300;
