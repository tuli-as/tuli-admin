import "server-only";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { KeyCaller } from "@/lib/api/keys";
import { OPERATIONS, runOperation, type Operation } from "@/lib/api/operations";
import { availableFor } from "@/lib/api/scopes";
import type { TenantModules } from "@/lib/tenant/types";

// Tuli's MCP server for one business and one key (docs/mcp.md): the operations the key may use here
// (src/lib/api/operations.ts), as tools. A new server per request (stateless Streamable HTTP), so nothing of
// one business or key is kept for the next.

const INSTRUCTIONS = `Du er koblet til én bedrift i Tuli, med en nøkkel bedriften har laget. Tider er Oslo-tid (Europe/Oslo).
- Start med «bedriften» for å se hva du har lov til.
- Spør brukeren før du bestiller, flytter eller avbestiller, og si hva du skal gjøre.
- Bestill bare tider du har fått fra «ledige_tider».
- Ikke spør etter eller skriv helseopplysninger. Timer som er betalt på nett, avbestilles i admin.`;

/** Most array elements and object keys in one tool call; the tools take a handful of plain fields. Off in the SDK unless set (GHSA-46jr-4wx8-v453). */
const MAX_INPUT_ELEMENTS = 100;

/** The tools this key gets at this business: its permissions and the functions that are on */
export function toolsFor(caller: KeyCaller, modules: TenantModules): Operation[] {
  return availableFor(OPERATIONS, caller.scopes, { modules, health: caller.health });
}

export function buildMcpServer(caller: KeyCaller, tenant: { name: string; modules: TenantModules }): McpServer {
  const server = new McpServer({ name: "tuli", title: `Tuli: ${tenant.name}`, version: "1.0.0" }, { instructions: INSTRUCTIONS, maxToolInputElements: MAX_INPUT_ELEMENTS });
  for (const operation of toolsFor(caller, tenant.modules)) {
    server.registerTool(
      operation.name,
      {
        title: operation.title,
        description: operation.description,
        inputSchema: operation.input,
        annotations: { readOnlyHint: !operation.changes, destructiveHint: Boolean(operation.destructive), idempotentHint: !operation.changes, openWorldHint: false },
      },
      async (args: unknown) => {
        const result = await runOperation(operation, args, caller);
        const body = result.ok ? result.data : { feil: result.error };
        return { content: [{ type: "text" as const, text: JSON.stringify(body, null, 2) }], isError: !result.ok };
      }
    );
  }
  return server;
}
