"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

// Anonymous visit statistics (Tuli admin → Kundestatistikk): counts each page view, and whether it
// started a visit (the first page, reached from another site or typed in). Nothing is stored in
// the browser and no cookies are used, so it needs no consent. Only on the live site.
export default function VisitCounter() {
  const pathname = usePathname();
  const first = useRef(true);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    let referrer = "";
    let entry = false;
    if (first.current) {
      first.current = false;
      try {
        const from = document.referrer ? new URL(document.referrer) : null;
        entry = !from || from.host !== location.host;
        if (from && entry) referrer = from.origin;
      } catch {
        entry = true;
      }
    }
    try {
      const body = JSON.stringify({ path: pathname, entry, referrer });
      if (!navigator.sendBeacon?.("/api/besok", body)) void fetch("/api/besok", { method: "POST", body, keepalive: true }).catch(() => {});
    } catch {
      // Statistics must never get in the way
    }
  }, [pathname]);

  return null;
}
