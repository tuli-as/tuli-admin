import Link from "next/link";
import { Bot, ChevronDown, ChevronRight, ShieldCheck } from "lucide-react";
import { PageHeader, StatusBadge } from "@/components/admin/page-kit";
import { requireAdminPage } from "@/lib/auth/admin";
import { listAdminAccess } from "@/lib/admin/access";
import { AREAS, ROLES, roleOf, shownAreas } from "@/lib/auth/roles";
import { getTenant } from "@/lib/tenant/context";
import { hasOrCanAsk } from "@/lib/tenant/industry";
import AddAdminForm from "./AddAdminForm";
import AccessEditor from "./AccessEditor";
import RemoveAdminButton from "./RemoveAdminButton";

export const metadata = { title: "Tilganger" };
export const dynamic = "force-dynamic";

const dateFormat = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short", year: "numeric" });

/**
 * Admin → Innstillinger → Tilganger: who can log in to the admin, and what each may open (roles, Ryan
 * 2026-11-29; src/lib/auth/roles.ts). A role says what a person does in the business; under it, areas
 * can be taken away or given one by one. The owners have everything and are not changed here, and
 * nobody changes their own role. Under the list: what each role opens.
 */
export default async function AdminAccessPage() {
  const admin = await requireAdminPage();
  const [people, tenant] = await Promise.all([listAdminAccess(), getTenant()]);
  // Only the areas this business can have: no till or journal for a hairdresser (roles.ts)
  const shown = shownAreas((plugin) => hasOrCanAsk(plugin, tenant));
  const areas = AREAS.filter((a) => shown.includes(a.id));

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        back={{ href: "/admin/innstillinger", label: "Innstillinger" }}
        title="Tilganger"
        summary="Hvem som kan logge inn i admin, hvilken rolle de har, og hva de kan se og endre."
      />

      <AddAdminForm />

      <Link href="/admin/tilganger/ai" className="glass-kort mt-3 flex items-center justify-between gap-3 rounded-[22px] px-5 py-3.5 text-sm hover:bg-foreground/[0.02]">
        <span>
          <span className="flex items-center gap-2 font-medium">
            <Bot className="h-4 w-4" aria-hidden /> AI og API
          </span>
          <span className="block text-foreground/65">Nøkler som lar en AI-assistent, som Claude, se og bestille timer og se ordrene.</span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-foreground/40" aria-hidden />
      </Link>

      <ul className="mt-4 space-y-2">
        {people.map((p) => {
          const you = p.email === admin.email.toLowerCase();
          const role = roleOf(p.role);
          const editable = !p.owner && !you;
          return (
            <li key={p.email} className="glass-kort rounded-[22px]">
              <details className="group/person">
                <summary className={`flex list-none flex-wrap items-center justify-between gap-3 px-4 py-3.5 [&::-webkit-details-marker]:hidden ${editable ? "cursor-pointer" : "pointer-events-none"}`}>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-medium">
                      <span className="break-all">{p.name || p.email}</span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-normal text-primary">
                        {p.owner && <ShieldCheck className="h-3 w-3" aria-hidden />} {role.label}
                        {p.custom && " · tilpasset"}
                      </span>
                      {you && <StatusBadge tone="neutral">Deg</StatusBadge>}
                    </p>
                    <p className="text-sm text-foreground/65">
                      {p.name && <span className="break-all">{p.email} · </span>}
                      {p.name === null ? (
                        <span className="text-[#6B5235]">Har ikke laget konto ennå</span>
                      ) : p.addedAt ? (
                        `Lagt til ${dateFormat.format(p.addedAt)}${p.addedBy ? ` av ${p.addedBy}` : ""}`
                      ) : (
                        "Fast tilgang"
                      )}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {p.role === "eier" ? "Har tilgang til alt." : `Har: ${areas.filter((a) => p.areas.includes(a.id)).map((a) => a.label).join(", ") || "ingenting"}`}
                    </p>
                  </div>
                  {editable && (
                    <span className="inline-flex items-center gap-1 text-sm font-medium text-primary">
                      Endre <ChevronDown className="h-4 w-4 transition-transform group-open/person:rotate-180" aria-hidden />
                    </span>
                  )}
                </summary>
                {editable && (
                  <div className="space-y-4 border-t border-foreground/[0.06] px-4 pt-3 pb-4">
                    <AccessEditor email={p.email} role={p.role} areas={p.areas} custom={p.custom} shown={shown} />
                    <RemoveAdminButton email={p.email} />
                  </div>
                )}
              </details>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">Eiere er satt opp ved registreringen og kan ikke endres her. Du kan ikke endre eller fjerne din egen tilgang.</p>

      {/* What each role opens */}
      <section aria-labelledby="roller" className="mt-8">
        <h2 id="roller" className="mb-3 text-lg">
          Rollene
        </h2>
        <div className="glass-kort overflow-x-auto rounded-[22px]">
          <table className="w-full min-w-[40rem] text-sm">
            <thead>
              <tr className="border-b border-foreground/[0.06] text-left text-xs text-muted-foreground">
                <th scope="col" className="px-4 py-3 font-medium">
                  Område
                </th>
                {ROLES.map((r) => (
                  <th key={r.id} scope="col" className="px-3 py-3 text-center font-medium">
                    {r.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {areas.map((a) => (
                <tr key={a.id} className="border-b border-foreground/[0.04] last:border-0">
                  <th scope="row" className="px-4 py-2.5 text-left font-normal">
                    <span className="block font-medium">{a.label}</span>
                    <span className="block text-xs text-foreground/55">{a.text}</span>
                  </th>
                  {ROLES.map((r) => {
                    const has = (r.areas as readonly string[]).includes(a.id);
                    return (
                      <td key={r.id} className="px-3 py-2.5 text-center">
                        {has ? (
                          <span className="text-ok" aria-label="Ja">
                            ✓
                          </span>
                        ) : (
                          <span className="text-foreground/25" aria-label="Nei">
                            –
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Alle har Hjem, Oversikt og Min konto. Under hver person kan områder tas bort eller gis.</p>
      </section>
    </div>
  );
}
