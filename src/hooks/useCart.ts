"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { BROWSER_KEYS, moveOldKey } from "@/lib/browser-keys";
import type { CartItem } from "@/types/cart";

const MAX_PER_LINE = 20;

interface CartStore {
  items: CartItem[];
  addItem: (item: CartItem) => void;
  removeItem: (productId: string, variantId?: string) => void;
  updateQuantity: (productId: string, quantity: number, variantId?: string) => void;
  /** Replace the cart with the server's version (current prices and stock) */
  replaceItems: (items: CartItem[]) => void;
  clearCart: () => void;
  totalItems: () => number;
  totalPrice: () => number;
}

const sameLine = (a: Pick<CartItem, "productId" | "variantId">, productId: string, variantId?: string) =>
  a.productId === productId && a.variantId === variantId;

const cap = (quantity: number, item: Pick<CartItem, "maxQuantity">) =>
  Math.min(quantity, MAX_PER_LINE, item.maxQuantity ?? MAX_PER_LINE);

// Before the store reads the cart from the browser: a cart kept under the old name comes along
moveOldKey(BROWSER_KEYS.cart);

export const useCart = create<CartStore>()(
  persist(
    (set, get) => ({
      items: [],

      addItem: (item) => {
        const { items } = get();
        const existing = items.find((i) => sameLine(i, item.productId, item.variantId));
        set({
          items: existing
            ? items.map((i) => (i === existing ? { ...i, quantity: cap(i.quantity + item.quantity, i) } : i))
            : [...items, item],
        });
      },

      removeItem: (productId, variantId) => {
        set({ items: get().items.filter((i) => !sameLine(i, productId, variantId)) });
      },

      updateQuantity: (productId, quantity, variantId) => {
        if (quantity <= 0) {
          get().removeItem(productId, variantId);
          return;
        }
        set({
          items: get().items.map((i) => (sameLine(i, productId, variantId) ? { ...i, quantity: cap(quantity, i) } : i)),
        });
      },

      replaceItems: (items) => set({ items }),

      clearCart: () => set({ items: [] }),

      totalItems: () => get().items.reduce((sum, i) => sum + i.quantity, 0),

      totalPrice: () => get().items.reduce((sum, i) => sum + i.price * i.quantity, 0),
    }),
    { name: BROWSER_KEYS.cart }
  )
);
