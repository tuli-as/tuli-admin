// Gavekortet kunden har kjøpt: siden ligger i gavekort-pluginen (src/plugins/giftCards/pages/site/GiftCardViewPage.tsx, docs/plugins.md fase 4).
// Next.js trenger filen her, og innstillingene for siden må stå i den.
import Page from "@/plugins/giftCards/pages/site/GiftCardViewPage";
import { visitorPage } from "@/lib/tenant/visitors";

export { metadata } from "@/plugins/giftCards/pages/site/GiftCardViewPage";
export default visitorPage(Page);
export const dynamic = "force-dynamic";
