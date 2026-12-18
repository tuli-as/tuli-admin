"use client";

import { createContext, useContext, type ReactNode } from "react";

// The folder the admin's image uploads go in: empty in the business's own Blob store, «<id>/» in
// Tuli's shared store (src/lib/tenant/platform-keys.ts). Set once by the admin layout.

const UploadPrefixContext = createContext("");

export function UploadPrefixProvider({ prefix, children }: { prefix: string; children: ReactNode }) {
  return <UploadPrefixContext.Provider value={prefix}>{children}</UploadPrefixContext.Provider>;
}

export const useUploadPrefix = () => useContext(UploadPrefixContext);
