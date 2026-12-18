// Siden ligger i pluginen for egne sider (src/plugins/pages/pages/admin/[id]/page.tsx, docs/plugins.md fase 4). Next.js trenger filen her,
// og innstillingene må stå i den.
export { default, metadata } from "@/plugins/pages/pages/admin/[id]/page";
export const dynamic = "force-dynamic";
