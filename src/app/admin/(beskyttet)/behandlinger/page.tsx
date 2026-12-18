import Image from "next/image";
import { PageAction, PageHeader, StatusBadge } from "@/components/admin/page-kit";
import Link from "@/components/admin/Link";
import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import { requireAdminPage } from "@/lib/auth/admin";
import { hasFromPrice, listTreatmentsForAdmin, lowestPrice } from "@/lib/treatments";
import { CATEGORY_COLORS, categoryLook, categoryTheme } from "@/lib/treatment-theme";
import { cn, formatPrice } from "@/lib/utils";
import { moveTreatment } from "./actions";
import CategoryForm from "./CategoryForm";
import { getWords } from "@/lib/tenant/get-words";
import { hasModule } from "@/lib/tenant/context";

export async function generateMetadata() {
  return { title: (await getWords()).Services };
}
export const dynamic = "force-dynamic";

export default async function AdminTreatmentsPage({ searchParams }: { searchParams: Promise<{ lagret?: string }> }) {
  await requireAdminPage();
  const w = await getWords();
  const [{ lagret }, { categories, groups }] = await Promise.all([searchParams, listTreatmentsForAdmin()]);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title={w.Services}
        summary={<>
        Priser, tekster og bilder for {w.services} på nettsiden. Endringer vises med en gang.
        {/* A business that books in another system until booking is on (docs/booking.md) */}
        {!(await hasModule("booking")) && " Timebestillingen er fortsatt i bookingsystemet."}
      </>}
        actions={
          <PageAction href="/admin/behandlinger/ny" primary>
            <Plus className="h-4 w-4" aria-hidden /> Ny {w.service}
          </PageAction>
        }
      />

      {lagret && (
        <p role="status" className="mb-4 rounded-2xl border border-ok-line bg-ok-soft px-4 py-3 text-sm text-ok">
          {w.theService.charAt(0).toUpperCase() + w.theService.slice(1)} er lagret.
        </p>
      )}

      <div className="space-y-6">
        {groups.map((group) => {
          const category = categories.find((c) => c.slug === group.slug)!;
          const theme = categoryTheme(group);
          const Icon = theme.icon;
          return (
            <section key={group.slug} aria-labelledby={`kat-${group.slug}`} className="glass-kort rounded-[22px] overflow-hidden">
              <div className={cn("border-b px-4 py-3", theme.tint)}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 id={`kat-${group.slug}`} className={cn("flex items-center gap-2 font-medium", theme.text)}>
                    <Icon className="h-4 w-4" aria-hidden /> {group.name}
                  </h2>
                  <Link href={`/admin/behandlinger/ny?kategori=${group.slug}`} className="inline-flex items-center gap-1 text-sm text-foreground/70 hover:text-foreground">
                    <Plus className="h-4 w-4" aria-hidden /> Legg til
                  </Link>
                </div>
                <CategoryForm category={category} look={categoryLook(group)} />
              </div>
              {group.treatments.length === 0 ? (
                <p className="px-4 py-6 text-sm text-foreground/65">Ingen {w.services} i denne kategorien ennå.</p>
              ) : (
                <ul className="divide-y">
                  {group.treatments.map((t, i) => (
                    <li key={t.id} className="flex items-center gap-2 pr-3">
                      <Link href={`/admin/behandlinger/${t.id}`} className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 hover:bg-background/60">
                        <span className={cn("relative h-11 w-11 shrink-0 overflow-hidden rounded-lg", t.image ? "bg-white" : theme.soft)}>
                          {t.image ? (
                            <Image src={t.image} alt="" width={44} height={44} className="h-full w-full object-cover" />
                          ) : (
                            <Icon className={cn("m-auto h-full w-4", theme.text)} aria-hidden />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{t.name}</span>
                          <span className="block text-sm text-foreground/65">
                            {t.prices.length ? `${hasFromPrice(t) ? "fra " : ""}${formatPrice(lowestPrice(t))}` : "Ingen pris"}
                            {t.duration && ` · ${t.duration}`}
                          </span>
                        </span>
                        {!t.published && <StatusBadge tone="neutral">Skjult</StatusBadge>}
                      </Link>
                      <div className="flex flex-col">
                        {(["up", "down"] as const).map((direction) => (
                          <form key={direction} action={moveTreatment}>
                            <input type="hidden" name="id" value={t.id} />
                            <input type="hidden" name="direction" value={direction} />
                            <button
                              type="submit"
                              disabled={direction === "up" ? i === 0 : i === group.treatments.length - 1}
                              className="rounded-full p-1 text-foreground/60 hover:bg-secondary hover:text-foreground disabled:opacity-25"
                              aria-label={direction === "up" ? `Flytt «${t.name}» opp` : `Flytt «${t.name}» ned`}
                            >
                              {direction === "up" ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />}
                            </button>
                          </form>
                        ))}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>

      <div className="mt-6">
        {/* A new category gets a colour no other category uses */}
        <CategoryForm
          look={{
            color: Object.keys(CATEGORY_COLORS).find((c) => !groups.some((g) => categoryLook(g).color === c)) ?? "sand",
            icon: "sparkles",
          }}
        />
      </div>
    </div>
  );
}
