import type { TenantCommand } from "@/lib/tenant/command";

// Ingen lukkede plugins i den åpne utgaven
export const CLOSED_COMMANDS: Readonly<Record<string, TenantCommand>> = {};
