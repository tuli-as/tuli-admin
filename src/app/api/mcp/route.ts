import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { authenticateKey } from "@/lib/api/keys";
import { buildMcpServer } from "@/lib/mcp/server";
import { getTenant } from "@/lib/tenant/context";

// Tuli's MCP server for AI assistants (docs/mcp.md), at the business's own address: https://<domain>/api/mcp.
// The business comes from the address (src/proxy.ts sets it, getTenant() reads it), and the key in
// «Authorization: Bearer tuli_…» is looked up only in that business's database (src/lib/api/keys.ts).
// Stateless Streamable HTTP with JSON answers: every request stands alone, which suits serverless.

export const dynamic = "force-dynamic";

/** Largest request body; the SDK's own limit is 4 MiB, far more than a tool call needs (larger gets 413) */
const MAX_BODY_BYTES = 256 * 1024;

async function handle(request: Request): Promise<Response> {
  const caller = await authenticateKey(request.headers.get("authorization"));
  if ("error" in caller) {
    return Response.json(
      { jsonrpc: "2.0", error: { code: -32001, message: caller.error }, id: null },
      { status: 401, headers: { "WWW-Authenticate": 'Bearer realm="Tuli"' } }
    );
  }
  const server = buildMcpServer(caller, await getTenant());
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true, maxRequestBodySize: MAX_BODY_BYTES });
  await server.connect(transport);
  return transport.handleRequest(request);
}

export { handle as GET, handle as POST, handle as DELETE };
