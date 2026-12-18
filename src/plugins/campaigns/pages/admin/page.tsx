import Link from "@/components/admin/Link";
import { PageAction, PageHeader, StatusBadge, type Tone } from "@/components/admin/page-kit";
import { ArrowDown, ArrowRight, ArrowUp, Gift, House, Package, Plus, ShoppingBag, Sparkles, BadgePercent } from "lucide-react";
import { requireAdminPage } from "@/lib/auth/admin";
import { getTenant } from "@/lib/tenant/context";
import { wordsFor } from "@/lib/tenant/words";
import {
  campaignStatus,
  formatCampaignDate,
  giftCardCampaignTitle,
  listCampaigns,
  productsOnSale,
  todayInOslo,
  type CampaignStatus,
} from "../../api/campaigns";
import { giftCardBonusText } from "@/plugins/giftCards/shared";
import { getProducts } from "@/plugins/shop/api/catalog";
import { getTreatmentGroups } from "@/lib/treatments";
import { formatPrice } from "@/lib/utils";
import { moveCampaign } from "./actions";

export const metadata = { title: "Kampanjer" };

const STATUS: Record<CampaignStatus, { label: string; tone: Tone }> = {
  aktiv: { label: "Vises nå", tone: "ok" },
  planlagt: { label: "Planlagt", tone: "info" },
  avsluttet: { label: "Avsluttet", tone: "neutral" },
  skjult: { label: "Skjult", tone: "neutral" },
};

const KIND = {
  treatment: { label: "Behandling", icon: Sparkles },
  product: { label: "Produkt", icon: Package },
  shop: { label: "Alle tilbud", icon: ShoppingBag },
  giftcard: { label: "Gavekort", icon: Gift },
  sale: { label: "Rabatt på varer", icon: BadgePercent },
};

/** What a sale covers, in the list */
const SCOPE: Record<string, string> = { alle: "alle varene", kategori: "en kategori", merke: "et merke", varer: "utvalgte varer" };

export default async function AdminCampaignsPage({ searchParams }: { searchParams: Promise<{ lagret?: string }> }) {
  await requireAdminPage();
  const { modules, settings } = await getTenant();
  // «Tjenester» at a salon, «Behandlinger» at a clinic (words.ts)
  const w = wordsFor(settings);
  const [{ lagret }, campaigns, onSale, products, groups] = await Promise.all([
    searchParams,
    listCampaigns(),
    productsOnSale(),
    getProducts(),
    getTreatmentGroups(),
  ]);
  const treatmentName = (slug: string) => groups.flatMap((g) => g.treatments).find((t) => t.slug === slug)?.name;
  const today = todayInOslo();

  const describe = (c: (typeof campaigns)[number]) => {
    if (c.kind === "product") {
      const product = products.find((p) => p.slug === c.productSlug);
      return product ? `${product.name} · ${formatPrice(product.price)}` : "Produktet finnes ikke lenger";
    }
    if (c.kind === "shop") return `${onSale.length} produkter med førpris`;
    if (c.kind === "giftcard") {
      return c.bonusOre && c.bonusStepOre ? `Bonus ${giftCardBonusText({ bonusOre: c.bonusOre, stepOre: c.bonusStepOre })}` : "";
    }
    const treatment = c.treatmentSlug ? treatmentName(c.treatmentSlug) : null;
    return [treatment, c.priceOre != null && formatPrice(c.priceOre / 100)].filter(Boolean).join(" · ");
  };

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Kampanjer"
        // Only the pages this business has (a shop has no treatments, Ryan 2026-11-29)
        summary={<>
        Kampanjene vises i denne rekkefølgen på forsiden.
        {modules.treatments && (
          <>
            {" "}{w.Services} vises også på{" "}
            <a href="/kampanjer/behandlinger" target="_blank" className="underline underline-offset-2">kampanjesiden</a>.
          </>
        )}
        {modules.giftCards && (
          <>
            {" "}Gavekortkampanjer vises på{" "}
            <a href="/gavekort" target="_blank" className="underline underline-offset-2">gavekortsiden</a>.
          </>
        )}
        {modules.shop && " Rabatt på varer vises på varene i nettbutikken."}
      </>}
        actions={
          <PageAction href="/admin/kampanjer/ny" primary>
            <Plus className="h-4 w-4" aria-hidden /> Ny kampanje
          </PageAction>
        }
      />

      {lagret && (
        <p role="status" className="mb-4 rounded-2xl border border-ok-line bg-ok-soft px-4 py-3 text-sm text-ok">
          Kampanjen er lagret.
        </p>
      )}

      <div className="glass-kort rounded-[22px] overflow-hidden">
        {campaigns.length === 0 ? (
          <p className="px-4 py-10 text-center text-foreground/70">Ingen kampanjer ennå. Trykk «Ny kampanje» for å lage den første.</p>
        ) : (
          <ul className="divide-y">
            {campaigns.map((c, i) => {
              const status = STATUS[campaignStatus(c, today)];
              const { label: kindLabel, icon: Icon } = KIND[c.kind];
              const label = c.kind === "treatment" ? w.Service : kindLabel;
              return (
                <li key={c.id} className="flex items-center gap-2 pr-3">
                  <Link href={`/admin/kampanjer/${c.id}`} className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-3 px-4 py-3.5 hover:bg-background/60">
                    <span className="min-w-0">
                      <span className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                        <Icon className="h-3.5 w-3.5" aria-hidden /> {label}
                        {c.showOnHome && (
                          <span className="inline-flex items-center gap-1 font-normal text-foreground/70">
                            · <House className="h-3 w-3" aria-hidden /> forsiden
                          </span>
                        )}
                      </span>
                      <span className="block font-medium">{c.kind === "giftcard" ? giftCardCampaignTitle(c) : c.title || (c.kind === "shop" ? "Alle tilbud" : c.kind === "sale" ? `${c.badge} på ${SCOPE[c.saleScope] ?? "varene"}` : c.kind === "product" ? c.productSlug : "—")}</span>
                      <span className="block text-sm text-foreground/65">
                        {[describe(c), c.startsOn && `fra ${formatCampaignDate(c.startsOn)}`, c.endsOn && `til ${formatCampaignDate(c.endsOn)}`]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                    <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
                  </Link>
                  <div className="flex flex-col">
                    {(["up", "down"] as const).map((direction) => (
                      <form key={direction} action={moveCampaign}>
                        <input type="hidden" name="id" value={c.id} />
                        <input type="hidden" name="direction" value={direction} />
                        <button
                          type="submit"
                          disabled={direction === "up" ? i === 0 : i === campaigns.length - 1}
                          className="rounded-full p-1 text-foreground/60 hover:bg-secondary hover:text-foreground disabled:opacity-25"
                          aria-label={direction === "up" ? `Flytt «${c.title}» opp` : `Flytt «${c.title}» ned`}
                        >
                          {direction === "up" ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />}
                        </button>
                      </form>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Products on offer only with the online shop (simulering 2026-11-29) */}
      {modules.shop && (
      <section aria-labelledby="produkter" className="glass-kort rounded-[22px] mt-6 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="produkter" className="flex items-center gap-2 font-medium">
              <ShoppingBag className="h-4 w-4 text-primary" aria-hidden /> Produkter på tilbud: {onSale.length}
            </h2>
            <p className="mt-1 text-sm text-foreground/70">
              Et produkt er på tilbud når det har en førpris. Kampanjen «Alle tilbud» viser hvert av dem som eget kort på forsiden.
            </p>
          </div>
          <Link href="/admin/produkter" className="inline-flex items-center gap-1 text-sm text-foreground/70 underline-offset-4 hover:underline">
            Til produktene <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>
      </section>
      )}
    </div>
  );
}
