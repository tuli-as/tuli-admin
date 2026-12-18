"use client";

import { createContext, useContext } from "react";

/** The admin address a click is on its way to (the path only), or null when nothing is loading. Set by AdminRail. */
export const PendingPath = createContext<string | null>(null);
export const usePendingPath = () => useContext(PendingPath);
