// Gavekort på nettsiden: siden ligger i gavekort-pluginen (src/plugins/giftCards/pages/site/GiftCardShopPage.tsx, docs/plugins.md fase 4).
// Next.js trenger filen her, og innstillingene for siden må stå i den.
import Page, { generateMetadata as pageMetadata } from "@/plugins/giftCards/pages/site/GiftCardShopPage";
import { visitorMetadata, visitorPage } from "@/lib/tenant/visitors";

export default visitorPage(Page);
export const generateMetadata = visitorMetadata(pageMetadata);
export const revalidate = 300;
