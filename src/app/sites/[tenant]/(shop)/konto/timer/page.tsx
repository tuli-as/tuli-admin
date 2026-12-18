// Siden ligger i booking-pluginen (src/plugins/booking/pages/site/konto/timer/page.tsx, docs/plugins.md fase 4). Next.js trenger filen her,
// og innstillingene for siden må stå i den.
import Page from "@/plugins/booking/pages/site/konto/timer/page";
import { visitorPage } from "@/lib/tenant/visitors";

export { metadata } from "@/plugins/booking/pages/site/konto/timer/page";
export default visitorPage(Page);
export const dynamic = "force-dynamic";
