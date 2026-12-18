import Link from "@/components/admin/Link";
import { PageAction, PageHeader } from "@/components/admin/page-kit";
import { Mail, MessageSquare, Plus, Users } from "lucide-react";
import { requireAdminPage } from "@/lib/auth/admin";
import { countSmsSubscribers, listNewsletters, newsletterAudience, type Newsletter } from "@/lib/newsletter";
import { cn } from "@/lib/utils";
import { hasModule } from "@/lib/tenant/context";

export const metadata = { title: "Nyhetsbrev" };
export const dynamic = "force-dynamic";

const dateFormat = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Oslo" });

function statusLabel(n: Newsletter & { total: number; sent: number }) {
  if (n.status === "draft") return { label: "Utkast", tone: "bg-secondary text-foreground/70" };
  if (n.status === "sending") return { label: `Sender – ${n.sent} av ${n.total}`, tone: "bg-info-soft text-info" };
  return { label: `Sendt til ${n.sent}`, tone: "bg-ok-soft text-ok" };
}

export default async function AdminNewslettersPage() {
  await requireAdminPage();
  const [newsletters, audience, sms, club] = await Promise.all([listNewsletters(), newsletterAudience(), countSmsSubscribers(), hasModule("club")]);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Nyhetsbrev"
        summary={<>Tilbud og nyheter på e-post til dem som har meldt seg på{club ? ", og medlemmene i kundeklubben" : ""}.</>}
        actions={
          <PageAction href="/admin/nyhetsbrev/ny" primary>
            <Plus className="h-4 w-4" aria-hidden /> Nytt nyhetsbrev
          </PageAction>
        }
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-2">
        <div className="glass-kort rounded-[22px] flex items-center gap-3 p-4">
          <Users className="h-5 w-5 text-primary" aria-hidden />
          <p className="text-sm">
            <span className="block font-serif text-2xl">{audience.length}</span>
            <span className="text-foreground/65">får nyhetsbrevet</span>
          </p>
        </div>
        <div className="glass-kort rounded-[22px] flex items-center gap-3 p-4">
          <MessageSquare className="h-5 w-5 text-primary" aria-hidden />
          <p className="text-sm">
            <span className="block font-serif text-2xl">{sms}</span>
            <span className="text-foreground/65">har sagt ja til SMS (utsending kommer senere)</span>
          </p>
        </div>
      </div>

      {/* Where the recipients come from, before there are any (simulering 2026-11-28: a shop without the club saw 0) */}
      {audience.length === 0 && (
        <p className="glass-kort rounded-[22px] mb-6 p-4 text-sm text-foreground/75">
          Ingen har meldt seg på ennå. Kundene melder seg på i seksjonen «Nyhetsbrev» på forsiden
          {club ? ", eller når de blir medlem i kundeklubben" : ""}.{" "}
          <Link href="/admin/nettside/rediger" className="font-medium underline underline-offset-2">
            Se forsiden
          </Link>
        </p>
      )}

      {newsletters.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-card p-8 text-center text-sm text-foreground/70">
          <Mail className="mx-auto h-6 w-6 text-foreground/40" aria-hidden />
          <p className="mt-2">Ingen nyhetsbrev ennå.</p>
        </div>
      ) : (
        <ul className="glass-kort rounded-[22px] divide-y overflow-hidden">
          {newsletters.map((n) => {
            const s = statusLabel(n);
            return (
              <li key={n.id}>
                <Link href={`/admin/nyhetsbrev/${n.id}`} className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-secondary/50">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{n.subject || "Uten emne"}</span>
                    <span className="block text-xs text-foreground/60">
                      {n.startedAt ? `Sendt ${dateFormat.format(n.startedAt)}` : `Laget ${dateFormat.format(n.createdAt)}`}
                    </span>
                  </span>
                  <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-xs", s.tone)}>{s.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
