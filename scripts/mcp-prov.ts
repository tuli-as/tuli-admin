// Tries Tuli's MCP server from a real MCP client (docs/mcp.md) against a simulated business on this machine
// (npm run sim, docs/simulering/README.md), with the dev server running (npm run dev). Makes a key for the
// business's owner, uses every tool, checks that the key does not work at another business, takes the key
// back and checks that it stops. The key is never printed. Only the local register and «sim-» businesses;
// e-mail only to Tuli's own addresses.
//
//   npm run mcp:prov -- sim-frisor [sim-hudklinikk]     (the second: a business the key must not open)
//   MCP_PROV_PORT=3001 npm run mcp:prov -- …            when the dev server is on another port

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { assertLocal } from "@/lib/tenant/provision-local";
import { runWithTenant } from "@/lib/tenant/context";
import { ownerEmails } from "@/lib/auth/owners";
import { createKey, revokeKey } from "@/lib/api/keys";
import { PLATFORM } from "@/closed/platform";
import { SCOPE_IDS } from "@/lib/api/scopes";
import { addDays, osloParts } from "@/lib/booking/time";

const TEST_EMAIL = PLATFORM.sandboxInbox.replace("@", "+mcp-prov@");

type Text = { content: { type: string; text?: string }[]; isError?: boolean };
const body = (r: unknown) => {
  const t = (r as Text).content.find((c) => c.type === "text")?.text ?? "";
  try {
    return JSON.parse(t);
  } catch {
    return t;
  }
};

async function connect(id: string, key: string) {
  const client = new Client({ name: "tuli-mcp-prov", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(`http://${id}.localhost:${process.env.MCP_PROV_PORT || 3000}/api/mcp`), { requestInit: { headers: { Authorization: `Bearer ${key}` } } }));
  return client;
}

async function refused(id: string, key: string): Promise<boolean> {
  try {
    const c = await connect(id, key);
    await c.listTools();
    await c.close();
    return false;
  } catch {
    return true;
  }
}

async function main() {
  process.loadEnvFile(".env.local");
  process.env.PROVISION_LOCAL = "1";
  assertLocal();
  const [id, other] = process.argv.slice(2);
  if (!id?.startsWith("sim-") || (other && !other.startsWith("sim-"))) throw new Error("Bare simulerte bedrifter: npm run mcp:prov -- sim-frisor [sim-hudklinikk]");

  const made = await runWithTenant(id, async () => {
    const [owner] = await ownerEmails();
    if (!owner) throw new Error(`${id} har ingen eier`);
    return createKey({ navn: "Prøve fra skript", tilganger: SCOPE_IDS, lagetAv: owner });
  });
  if ("error" in made) throw new Error(made.error);
  console.log(`Nøkkel laget hos ${id} (vises ikke), tilganger: ${made.tilganger.join(", ")}`);
  const key = made.key;
  const ok = (label: string, pass: boolean, detail = "") => console.log(`${pass ? "✓" : "✗"} ${label}${detail ? `: ${detail}` : ""}`);

  /** Whether a booking was made with TEST_EMAIL, so finn_kunde should find it */
  let booked = false;
  try {
    const client = await connect(id, key);
    const tools = (await client.listTools()).tools.map((t) => t.name);
    ok("verktøy", tools.length > 0, tools.join(", "));
    const call = async (name: string, args: Record<string, unknown> = {}) => {
      const r = await client.callTool({ name, arguments: args });
      return { error: Boolean((r as Text).isError), data: body(r) };
    };

    const info = await call("bedriften");
    ok("bedriften", !info.error, `${info.data.bedrift}${info.data.merk ? ` (${info.data.merk})` : ""}`);

    if (tools.includes("tjenester")) {
      const services = await call("tjenester");
      const first = services.data.tjenester?.[0];
      ok("tjenester", !services.error && Boolean(first), first ? `${services.data.tjenester.length} stk, første: ${first.navn} (${first.minutter} min, ${first.pris_kr} kr)` : "ingen");

      const tomorrow = addDays(osloParts(new Date()).date, 1);
      const slots = first ? await call("ledige_tider", { tjeneste_id: first.tjeneste_id, fra: tomorrow, til: addDays(tomorrow, 6) }) : null;
      const free = slots?.data.tider ?? [];
      ok("ledige_tider", Boolean(slots) && !slots!.error && free.length > 0, `${free.length} ledige, første ${free[0]?.dato} ${free[0]?.klokkeslett}`);

      const bad = await call("ledige_tider", { tjeneste_id: first?.tjeneste_id ?? 1, fra: tomorrow, til: addDays(tomorrow, 30) });
      ok("ledige_tider over 14 dager avvises", bad.error, bad.data.feil);

      if (tools.includes("bestill_time") && free.length > 1) {
        const time = await call("bestill_time", { tjeneste_id: first.tjeneste_id, dato: free[0].dato, klokkeslett: free[0].klokkeslett, navn: "Mcp Prøve", e_post: TEST_EMAIL });
        booked = !time.error;
        ok("bestill_time", !time.error, time.error ? time.data.feil : `time ${time.data.time_id} ${time.data.dato} ${time.data.klokkeslett} hos ${time.data.behandler}`);
        const again = await call("bestill_time", { tjeneste_id: first.tjeneste_id, dato: free[0].dato, klokkeslett: free[0].klokkeslett, navn: "Mcp Prøve 2", behandler_id: free[0].behandlere[0].behandler_id });
        ok("samme tid hos samme behandler avvises", again.error, again.data.feil);

        const day = await call("timer_for_dag", { dato: free[0].dato });
        const mine = day.data.timer?.find((t: { time_id: number }) => t.time_id === time.data.time_id);
        ok("timer_for_dag", !day.error && Boolean(mine), mine ? `${day.data.timer.length} timer, vår: ${mine.start} ${mine.tjeneste} ${"kunde" in mine ? `kunde «${mine.kunde}»` : "uten navn"}` : "fant ikke timen");

        const target = free.find((s: { dato: string; klokkeslett: string }) => s.klokkeslett !== free[0].klokkeslett) ?? free[1];
        const moved = await call("flytt_time", { time_id: time.data.time_id, dato: target.dato, klokkeslett: target.klokkeslett });
        ok("flytt_time", !moved.error, moved.error ? moved.data.feil : `til ${moved.data.dato} ${moved.data.klokkeslett}`);

        const cancelled = await call("avbestill_time", { time_id: time.data.time_id });
        ok("avbestill_time", !cancelled.error, cancelled.error ? cancelled.data.feil : "avbestilt");
        const twice = await call("avbestill_time", { time_id: time.data.time_id });
        ok("avbestille en avbestilt time avvises", twice.error, twice.data.feil);
      }
    }

    if (tools.includes("ordrer_for_dag")) {
      const orders = await call("ordrer_for_dag");
      ok("ordrer_for_dag", !orders.error, `${orders.data.ordrer?.length ?? 0} i dag, ${orders.data.venter_paa_sending} venter på sending`);
    }
    if (tools.includes("gavekort_saldo")) {
      const card = await call("gavekort_saldo", { kode: "FINNES-IKKE-0000" });
      ok("gavekort_saldo med ukjent kode", card.error, card.data.feil);
    }
    if (tools.includes("finn_kunde")) {
      const customer = await call("finn_kunde", { e_post: TEST_EMAIL });
      if (booked) ok("finn_kunde", !customer.error, customer.error ? customer.data.feil : `${customer.data.navn}, ${customer.data.timer} timer`);
      else ok("finn_kunde uten treff", customer.error, customer.data.feil);
    } else ok("finn_kunde ikke tilbudt", true, info.data.merk ?? "mangler tilgang");

    const unknown = await call("slett_alt");
    ok("ukjent verktøy avvises", unknown.error);
    await client.close();

    ok("feil nøkkel avvises", await refused(id, "tuli_" + "x".repeat(32)));
    if (other) ok(`nøkkelen virker ikke hos ${other}`, await refused(other, key));
  } finally {
    await runWithTenant(id, () => revokeKey(made.id));
    console.log("Nøkkelen er trukket tilbake.");
  }
  ok("tilbaketrukket nøkkel avvises", await refused(id, key));
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
);
