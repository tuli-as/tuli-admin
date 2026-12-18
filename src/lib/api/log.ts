import "server-only";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";

// What an assistant did with a key (docs/mcp.md): the tool, whether it went through, a short reason, and the
// ids it touched. Never names, e-mail addresses, phone numbers, gift card codes or free text: the callers
// pass only ids, and the reason is one of the operations' own short texts.

export type AgentLogRow = typeof schema.agentLogg.$inferSelect;

export async function logAgent(entry: { nokkelId: string; verktoy: string; ok: boolean; feil?: string; ider?: Record<string, number | string> }) {
  try {
    await getDb()
      .insert(schema.agentLogg)
      .values({ nokkelId: entry.nokkelId, verktoy: entry.verktoy, ok: entry.ok, feil: (entry.feil ?? "").slice(0, 200), ider: entry.ider ?? {} });
  } catch (error) {
    // The log must not stop the answer; the reason is only the database's
    console.error("[agent] could not write the log", { verktoy: entry.verktoy, error: String(error) });
  }
}

export async function listAgentLog(nokkelId: string, limit = 50): Promise<AgentLogRow[]> {
  return getDb().select().from(schema.agentLogg).where(eq(schema.agentLogg.nokkelId, nokkelId)).orderBy(desc(schema.agentLogg.at)).limit(limit);
}
