// Ett gavekort i admin: siden ligger i gavekort-pluginen (src/plugins/giftCards/pages/admin/GiftCardPage.tsx, docs/plugins.md fase 4).
// Next.js trenger filen her, og innstillingene for siden må stå i den.
export { default, generateMetadata } from "@/plugins/giftCards/pages/admin/GiftCardPage";
export const dynamic = "force-dynamic";
