// Siden ligger i nettbutikk-pluginen (src/plugins/shop/pages/admin/ordrer/[id]/page.tsx, docs/plugins.md fase 4). Next.js trenger filen her,
// og innstillingene må stå i den.
export { default, generateMetadata } from "@/plugins/shop/pages/admin/ordrer/[id]/page";
export const dynamic = "force-dynamic";
