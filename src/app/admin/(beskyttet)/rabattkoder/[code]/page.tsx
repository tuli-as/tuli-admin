// Siden ligger i rabattkoder-pluginen (src/plugins/discountCodes/pages/admin/[code]/page.tsx, docs/plugins.md fase 4). Next.js trenger filen her,
// og innstillingene må stå i den.
export { default, metadata } from "@/plugins/discountCodes/pages/admin/[code]/page";
export const dynamic = "force-dynamic";
