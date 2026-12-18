import Link from "@/components/admin/Link";
import { PageAction, PageHeader, StatusBadge } from "@/components/admin/page-kit";
import { CheckCircle2, Plus, Tag } from "lucide-react";
import { desc } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdminPage } from "@/lib/auth/admin";
import { redemptions } from "../../api/discounts";
import { discountLabel } from "../../shared/discount-amount";

export const metadata = { title: "Rabattkoder" };

const dateFormat = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Oslo" });

export default async function DiscountCodesPage({ searchParams }: { searchParams: Promise<{ lagret?: string }> }) {
  await requireAdminPage();
  const [{ lagret }, codes] = await Promise.all([searchParams, getDb().select().from(schema.discountCodes).orderBy(desc(schema.discountCodes.createdAt))]);
  const used = await Promise.all(codes.map((c) => redemptions(c.code)));
  const now = new Date();

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Rabattkoder"
        summary={<>Koder kundene skriver i handlekurven, og som gir rabatt før de betaler.</>}
        actions={
          <PageAction href="/admin/rabattkoder/ny" primary>
            <Plus className="h-4 w-4" aria-hidden /> Ny rabattkode
          </PageAction>
        }
      />

      {lagret && (
        <p role="status" className="mb-4 flex items-center gap-2 rounded-xl bg-ok-soft px-4 py-3 text-sm text-ok">
          <CheckCircle2 className="h-4 w-4" aria-hidden /> Rabattkoden er lagret.
        </p>
      )}

      {codes.length === 0 ? (
        <p className="rounded-2xl border border-dashed bg-card p-6 text-sm text-foreground/70">Ingen rabattkoder ennå.</p>
      ) : (
        <ul className="glass-kort rounded-[22px] divide-y overflow-hidden">
          {codes.map((c, i) => {
            const expired = c.endsAt != null && c.endsAt <= now;
            const usedUp = c.maxRedemptions != null && used[i] >= c.maxRedemptions;
            const status = !c.active ? "Av" : expired ? "Utløpt" : usedUp ? "Brukt opp" : "Aktiv";
            const rules = [
              c.membersOnly && "medlemmer",
              c.firstOrderOnly && "første bestilling",
              c.minSubtotalOre > 0 && `over ${c.minSubtotalOre / 100} kr`,
              c.endsAt && `til ${dateFormat.format(c.endsAt)}`,
            ].filter(Boolean);
            return (
              <li key={c.code}>
                <Link href={`/admin/rabattkoder/${encodeURIComponent(c.code)}`} className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-secondary/50">
                  <Tag className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block font-mono font-medium">
                      {c.code} <span className="font-sans font-normal text-foreground/70">· {discountLabel(c)}</span>
                    </span>
                    <span className="block truncate text-xs text-foreground/60">
                      {[rules.join(", ") || "alle kunder", `brukt ${used[i]}${c.maxRedemptions != null ? ` av ${c.maxRedemptions}` : ""} ganger`].join(" · ")}
                    </span>
                  </span>
                  <StatusBadge tone={status === "Aktiv" ? "ok" : "neutral"} className="shrink-0">
                    {status}
                  </StatusBadge>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
