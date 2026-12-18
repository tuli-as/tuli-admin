// Anonymous product statistics (Admin → Statistikk): a product page was seen, or a product was put
// in the cart. Sent without cookies or anything that identifies the visitor, so it needs no consent.
// Only from the live site: local development uses the same database.

export function countProductEvent(type: "view" | "cart", productId: string | number) {
  if (process.env.NODE_ENV !== "production") return;
  try {
    const body = JSON.stringify({ type, productId: Number(productId) });
    if (!navigator.sendBeacon?.("/api/statistikk", body)) {
      void fetch("/api/statistikk", { method: "POST", body, keepalive: true }).catch(() => {});
    }
  } catch {
    // Statistics must never get in the way of shopping
  }
}
