import "server-only";
import type { PluginServer } from "@/plugins/define-server";

// Ingen lukkede plugins i den åpne utgaven
export const CLOSED_SERVER: readonly PluginServer[] = [];
