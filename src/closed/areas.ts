import type { ClosedArea } from "@/lib/auth/define-area";

// Ingen lukkede plugins i den åpne utgaven, så ingen egne områder
export const CLOSED_AREAS = [] as const satisfies readonly ClosedArea[];
