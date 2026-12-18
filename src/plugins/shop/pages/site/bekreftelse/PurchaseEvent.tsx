"use client";

import { useEffect } from "react";
import { track, type AnalyticsItem } from "@/lib/analytics";
import { BROWSER_KEYS, moveOldKey } from "@/lib/browser-keys";

/** Tells Analytics about a completed purchase, once per order (reloading the page does not count it again) */
export default function PurchaseEvent(props: {
  orderId: number;
  value: number;
  tax: number;
  shipping: number;
  coupon: string;
  paymentType: string;
  items: AnalyticsItem[];
}) {
  useEffect(() => {
    const key = BROWSER_KEYS.purchase(props.orderId);
    moveOldKey(key);
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, "1");
    } catch {
      // Without storage it may be counted twice on reload; better than not at all
    }
    track("purchase", {
      transaction_id: String(props.orderId),
      value: props.value,
      tax: props.tax,
      shipping: props.shipping,
      coupon: props.coupon || undefined,
      payment_type: props.paymentType,
      items: props.items,
    });
  }, [props]);
  return null;
}
