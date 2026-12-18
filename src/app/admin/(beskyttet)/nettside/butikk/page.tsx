import { redirect } from "next/navigation";

/**
 * Admin → Nettside → Butikken (Ryan 2026-11-26) moved into the website builder (Ryan 2026-11-29): the web
 * shop's look is edited there as «Nettbutikken», with the shop beside it (ShopLookForm in a panel).
 */
export default function ShopLookPage() {
  redirect("/admin/nettside/rediger?side=butikk");
}
