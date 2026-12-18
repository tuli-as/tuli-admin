import { Receipt, Store, Truck } from "lucide-react";
import { isTuliAdmin, requireAdminPage } from "@/lib/auth/admin";
import { listOrders, type OrderWithItems } from "../../../api/orders";
import { isStripeConfigured } from "@/lib/stripe/config";
import OrderStatus from "@/components/admin/OrderStatus";
import { AttentionChips, EmptyState, FilterTabs, ListCard, ListHead, ListRow, PageAction, PageHeader, SearchField, Toolbar } from "@/components/admin/page-kit";
import { formatPrice } from "@/lib/utils";

export const metadata = { title: "Ordrer" };

const FILTERS: { value: string; label: string; match: (o: OrderWithItems) => boolean }[] = [
  { value: "", label: "Alle", match: (o) => o.paidAt != null },
  { value: "sending", label: "Til sending", match: (o) => o.status === "paid" },
  { value: "sendt", label: "Sendt", match: (o) => o.status === "shipped" },
  { value: "kansellert", label: "Kansellert", match: (o) => o.status === "cancelled" && o.paidAt != null },
  { value: "ufullfort", label: "Ikke fullført", match: (o) => o.paidAt == null },
];

const dateFormat = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

interface Props {
  searchParams: Promise<{ status?: string; q?: string }>;
}

export default async function AdminOrdersPage({ searchParams }: Props) {
  const tuli = isTuliAdmin(await requireAdminPage());
  const { status = "", q } = await searchParams;
  const all = await listOrders();
  const filter = FILTERS.find((f) => f.value === status) ?? FILTERS[0];
  const query = q?.trim().toLowerCase().replace(/^#/, "");
  const orders = all
    .filter(filter.match)
    .filter((o) => !query || [String(o.id), o.name, o.email].some((f) => f.toLowerCase().includes(query)));
  const toSend = all.filter((o) => o.status === "paid").length;
  const paidLastMonth = paidSince(all, 30);

  const filterHref = (value: string) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (value) params.set("status", value);
    const qs = params.toString();
    return qs ? `/admin/ordrer?${qs}` : "/admin/ordrer";
  };

  const cols = "grid-cols-[1fr_auto] sm:grid-cols-[5rem_1fr_8rem_6.5rem_8.5rem]";

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Ordrer"
        summary={`${paidLastMonth} ${paidLastMonth === 1 ? "betalt ordre" : "betalte ordrer"} siste 30 dager`}
        // Fraktoppsett is Tuli's (Ryan 2026-11-27)
        actions={
          tuli ? (
            <PageAction href="/admin/frakt">
              <Truck className="h-4 w-4" aria-hidden /> Fraktoppsett
            </PageAction>
          ) : undefined
        }
      />

      <AttentionChips items={[{ n: toSend, label: toSend === 1 ? "ordre til sending" : "ordrer til sending", href: filterHref("sending") }]} />

      {!(await isStripeConfigured()) && (
        <p className="mb-5 rounded-2xl border border-warn-line bg-warn-soft px-4 py-3 text-sm text-warn">
          Betaling er ikke slått på ennå. Kundene kan legge varer i handlekurven, men ikke betale før Stripe er koblet til.
        </p>
      )}

      <Toolbar>
        <SearchField placeholder="Ordrenummer, navn eller e-post" label="Søk i ordrer" defaultValue={q} keep={{ status }} />
        <FilterTabs label="Vis ordrer" items={FILTERS.map((f) => ({ href: filterHref(f.value), label: f.label, active: filter.value === f.value }))} />
      </Toolbar>

      <ListCard>
        {orders.length === 0 ? (
          <EmptyState icon={Receipt}>{query ? "Ingen ordrer passer søket." : "Ingen ordrer her ennå."}</EmptyState>
        ) : (
          <>
            <ListHead cols={cols}>
              <span>Ordre</span>
              <span>Kunde</span>
              <span>Dato</span>
              <span className="text-right">Beløp</span>
              <span className="text-right">Status</span>
            </ListHead>
            <ul>
              {orders.map((o) => {
                const count = o.items.reduce((sum, i) => sum + i.quantity, 0);
                return (
                  <ListRow key={o.id} cols={cols} href={`/admin/ordrer/${o.id}`}>
                    <span className="stat-number text-[15px]">#{o.id}</span>
                    <span className="col-start-1 row-start-2 min-w-0 sm:col-start-auto sm:row-start-auto">
                      <span className="block truncate font-medium">{o.name || o.email || "Ukjent kunde"}</span>
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        {o.shippingMethod === "pickup" && <Store className="h-3 w-3" aria-label="Kunden henter selv" />}
                        {count} {count === 1 ? "vare" : "varer"}
                      </span>
                    </span>
                    <span className="hidden text-muted-foreground sm:block">{dateFormat.format(o.createdAt)}</span>
                    <span className="stat-number text-right text-[15px]">{formatPrice(o.totalOre / 100)}</span>
                    <span className="flex justify-end">
                      <OrderStatus order={o} />
                    </span>
                  </ListRow>
                );
              })}
            </ul>
          </>
        )}
      </ListCard>
    </div>
  );
}

/** Orders paid the last `days` days */
function paidSince(orders: OrderWithItems[], days: number) {
  const from = Date.now() - days * 86_400_000;
  return orders.filter((o) => o.paidAt && o.paidAt.getTime() >= from).length;
}
