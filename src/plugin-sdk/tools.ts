import "server-only";
import type { z } from "zod";
import type { Scope } from "@/lib/api/scopes";
import type { WithId } from "@/plugins/access";
import { tool as coreTool, type Operation, type PluginTools } from "@/plugins/define-tools";

// Tilgangen «ai»: verktøy for AI-assistenter (docs/mcp.md), med tilgangene i `scopes` i manifestet
export const definePluginTools = (tools: WithId<PluginTools>) => tools as PluginTools;
/** `scope` er en av tilgangene i `scopes` i manifestet; importen feiler hvis den ikke står der */
export const tool = <S extends z.ZodRawShape>(t: Omit<Operation<S>, "modules" | "scope"> & { scope: string }) => coreTool(t as typeof t & { scope: Scope });
export { dato, fail, kr, startOf, today, when, type OpResult, type PluginTool, type PluginTools } from "@/plugins/define-tools";
