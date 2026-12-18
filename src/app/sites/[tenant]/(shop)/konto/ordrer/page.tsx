// Siden ligger i nettbutikk-pluginen (src/plugins/shop/pages/site/konto/ordrer/page.tsx, docs/plugins.md fase 4). Next.js trenger filen her,
// og innstillingene må stå i den.
import Page from "@/plugins/shop/pages/site/konto/ordrer/page";
import { visitorPage } from "@/lib/tenant/visitors";

export { metadata } from "@/plugins/shop/pages/site/konto/ordrer/page";
export default visitorPage(Page);
export const dynamic = "force-dynamic";
