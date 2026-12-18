// Siden ligger i kurs-pluginen (src/plugins/courses/pages/site/konto/kurs/page.tsx, docs/plugins.md fase 4). Next.js trenger filen her,
// og innstillingene må stå i den.
import Page from "@/plugins/courses/pages/site/konto/kurs/page";
import { visitorPage } from "@/lib/tenant/visitors";

export { metadata } from "@/plugins/courses/pages/site/konto/kurs/page";
export default visitorPage(Page);
export const dynamic = "force-dynamic";
