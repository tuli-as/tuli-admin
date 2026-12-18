"use client";

import { useEffect } from "react";
import { useCart } from "@/hooks/useCart";

/** Empties the cart once the customer is back from payment */
export default function ClearCart() {
  const clearCart = useCart((state) => state.clearCart);
  useEffect(() => clearCart(), [clearCart]);
  return null;
}
