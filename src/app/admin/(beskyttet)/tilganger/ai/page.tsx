import { Bot } from "lucide-react";
import { EmptyState, PageHeader, StatusBadge } from "@/components/admin/page-kit";
import { requireAdminPage } from "@/lib/auth/admin";
import { listKeys, scopeContextFor } from "@/lib/api/keys";
import { listAgentLog } from "@/lib/api/log";
import { SCOPES, grantableScopes } from "@/lib/api/scopes";
import { getSite } from "@/lib/tenant/context";
import CreateKeyForm from "./CreateKeyForm";
import RevokeKeyButton from "./RevokeKeyButton";

export const metadata = { title: "AI og API" };
export const dynamic = "force-dynamic";

const dateFormat = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Oslo" });
const timeFormat = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Oslo" });

/**
 * Admin → Tilganger → AI og API (docs/mcp.md, Ryan 2026-12-08): keys that let an AI assistant such as Claude
 * or ChatGPT use chosen functions here through MCP, what each may do, and what each has done.
 */
export default async function AiKeysPage() {
  const admin = await requireAdminPage();
  const [keys, ctx, site] = await Promise.all([listKeys(), scopeContextFor(admin.email), getSite()]);
  const grantable = ctx ? grantableScopes(ctx) : [];
  const logs = await Promise.all(keys.map((k) => listAgentLog(k.id, 20)));
  const label = (id: string) => SCOPES.find((s) => s.id === id)?.label ?? id;
  const address = `${site.siteUrl.replace(/\/$/, "")}/api/mcp`;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        back={{ href: "/admin/tilganger", label: "Tilganger" }}
        title="AI og API"
        summary="Nøkler som lar en AI-assistent, for eksempel Claude, bruke utvalgte funksjoner hos dere: se ledige tider, bestille og flytte timer, og se dagens ordrer."
      />

      <CreateKeyForm scopes={SCOPES.filter((s) => grantable.includes(s.id)).map((s) => ({ id: s.id, label: s.label }))} />

      <div className="mt-4 rounded-[22px] border border-foreground/[0.08] p-5 text-sm">
        <p className="font-medium">Slik kobler du til</p>
        <p className="mt-1 text-foreground/70">
          Adressen er <code className="break-all rounded bg-foreground/[0.05] px-1.5 py-0.5 font-mono text-xs">{address}</code>, og nøkkelen sendes som{" "}
          <code className="rounded bg-foreground/[0.05] px-1.5 py-0.5 font-mono text-xs">Authorization: Bearer tuli_…</code>.
        </p>
        <p className="mt-2 text-foreground/70">Assistenten kan aldri se journalen eller kassen, ta betalt eller gi pengene tilbake, eller endre innstillinger og tilganger.</p>
        {ctx?.health && <p className="mt-2 text-foreground/70">Dere er en helsebedrift: assistenten ser ikke navnene på kundene, og kan ikke slå opp kunder.</p>}
      </div>

      <h2 className="mt-8 mb-3 text-lg">Nøklene</h2>
      {keys.length === 0 ? (
        <EmptyState icon={Bot}>Ingen nøkler ennå.</EmptyState>
      ) : (
        <ul className="space-y-2">
          {keys.map((k, i) => (
            <li key={k.id} className="glass-kort rounded-[22px] px-4 py-3.5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    <span className="break-all">{k.navn}</span>
                    {k.trukketAt ? <StatusBadge tone="neutral">Trukket tilbake</StatusBadge> : <StatusBadge tone="ok">I bruk</StatusBadge>}
                  </p>
                  <p className="text-sm text-foreground/65">
                    <code className="font-mono text-xs">{k.prefiks}…</code> · laget {dateFormat.format(k.createdAt)} av {k.lagetAv}
                    {k.sistBrukt ? ` · sist brukt ${timeFormat.format(k.sistBrukt)}` : " · ikke brukt ennå"}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">Kan: {k.tilganger.map(label).join(", ")}</p>
                </div>
                {!k.trukketAt && <RevokeKeyButton id={k.id} navn={k.navn} />}
              </div>
              {logs[i].length > 0 && (
                <details className="mt-3 border-t border-foreground/[0.06] pt-2">
                  <summary className="cursor-pointer text-sm text-primary">Hva den har gjort</summary>
                  <ul className="mt-2 space-y-1 text-xs">
                    {logs[i].map((l) => (
                      <li key={l.id} className="flex flex-wrap gap-x-2">
                        <span className="text-muted-foreground">{timeFormat.format(l.at)}</span>
                        <span className="font-mono">{l.verktoy}</span>
                        {Object.entries(l.ider).map(([key, value]) => (
                          <span key={key} className="text-foreground/60">
                            {key} {value}
                          </span>
                        ))}
                        {l.ok ? <span className="text-ok">ok</span> : <span className="text-danger">{l.feil || "feil"}</span>}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
