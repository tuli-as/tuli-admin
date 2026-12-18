import { Gift } from "lucide-react";
import { requireAdminPage } from "@/lib/auth/admin";
import { isUsable, listGiftCards, type GiftCard } from "../../lib/gift-cards";
import GiftCardStatusBadge from "../../components/GiftCardStatusBadge";
import { EmptyState, FilterTabs, ListCard, ListHead, ListRow, PageHeader, SearchField, StatusBadge, Toolbar } from "@/components/admin/page-kit";
import { formatPrice } from "@/lib/utils";
import CreateGiftCardForm from "./CreateGiftCardForm";
import { getWords } from "@/lib/tenant/get-words";

export const metadata = { title: "Gavekort" };

const FILTERS: { value: string; label: string; match: (c: GiftCard, now: Date) => boolean }[] = [
  { value: "", label: "Aktive", match: (c, now) => isUsable(c, now) },
  { value: "brukt", label: "Brukt opp", match: (c) => c.status === "active" && c.balanceOre <= 0 },
  { value: "utlopt", label: "Utløpt", match: (c, now) => c.status === "active" && c.balanceOre > 0 && !!c.expiresAt && c.expiresAt <= now },
  { value: "alle", label: "Alle solgte", match: (c) => c.paidAt != null },
  { value: "ufullfort", label: "Ikke betalt", match: (c) => c.paidAt == null },
];

const dateFormat = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short", year: "numeric" });

interface Props {
  searchParams: Promise<{ status?: string; q?: string }>;
}

export default async function AdminGiftCardsPage({ searchParams }: Props) {
  await requireAdminPage();
  const w = await getWords();
  const { status = "", q } = await searchParams;
  const all = await listGiftCards();
  const now = new Date();
  const filter = FILTERS.find((f) => f.value === status) ?? FILTERS[0];
  const query = q?.trim().toLowerCase().replace(/[^a-z0-9@.\s-]/g, "");
  const compact = query?.replace(/[^a-z0-9]/g, "");
  const cards = all
    .filter((c) => (query ? true : filter.match(c, now)))
    .filter(
      (c) =>
        !query ||
        c.code.toLowerCase().replace(/[^a-z0-9]/g, "").includes(compact ?? "") ||
        // The note holds the old Shopify reference ("…b7c7") for imported cards
        [c.buyerEmail, c.buyerName, c.recipientName, c.note].some((f) => f.toLowerCase().includes(query))
    );
  const active = all.filter((c) => isUsable(c, now));
  const outstanding = active.reduce((sum, c) => sum + c.balanceOre, 0);

  // Shopify only where there are cards from Shopify (from before the platform): a new business never had it
  const shopify = all.some((c) => c.source === "shopify");
  const filterHref = (value: string) => (value ? `/admin/gavekort?status=${value}` : "/admin/gavekort");

  const cols = "grid-cols-[1fr_auto] sm:grid-cols-[11rem_1fr_7rem_8rem_7rem]";

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Gavekort" summary={`${active.length} aktive gavekort · ${formatPrice(outstanding / 100)} til gode hos kundene`} />

      <div className="mb-6">
        <CreateGiftCardForm atPlace={w.atPlace} />
      </div>

      <Toolbar>
        <SearchField placeholder={shopify ? "Kode, navn, e-post eller Shopify-sluttsifre" : "Kode, navn eller e-post"} label="Søk i gavekort" defaultValue={q} className="md:w-96" />
        {!query && <FilterTabs label="Vis gavekort" items={FILTERS.map((f) => ({ href: filterHref(f.value), label: f.label, active: filter.value === f.value }))} />}
      </Toolbar>

      <ListCard>
        {cards.length === 0 ? (
          <EmptyState icon={Gift}>{query ? "Ingen gavekort passer søket." : "Ingen gavekort her."}</EmptyState>
        ) : (
          <>
            <ListHead cols={cols}>
              <span>Kode</span>
              <span>Til</span>
              <span>Dato</span>
              <span className="text-right">Saldo</span>
              <span className="text-right">Status</span>
            </ListHead>
            <ul>
              {cards.map((c) => (
                <ListRow key={c.id} cols={cols} href={`/admin/gavekort/${c.id}`}>
                  <span className="font-mono text-[13px] tracking-wider">{c.code}</span>
                  <span className="col-start-1 row-start-2 flex min-w-0 items-center gap-2 text-muted-foreground sm:col-start-auto sm:row-start-auto">
                    {c.source === "shopify" && <StatusBadge tone="neutral">Fra Shopify</StatusBadge>}
                    {c.source === "bonus" && <StatusBadge tone="info">Bonus</StatusBadge>}
                    <span className="truncate">
                      {c.recipientName ? `Til ${c.recipientName}` : c.buyerEmail || (c.source === "klinikk" ? `Solgt ${w.atPlace}` : "—")}
                    </span>
                  </span>
                  <span className="hidden text-muted-foreground sm:block">{dateFormat.format(c.paidAt ?? c.createdAt)}</span>
                  <span className="text-right tabular-nums">
                    <span className="stat-number text-[15px]">{formatPrice(c.balanceOre / 100)}</span>
                    {c.balanceOre !== c.amountOre && <span className="text-muted-foreground"> / {formatPrice(c.amountOre / 100)}</span>}
                  </span>
                  <span className="flex justify-end">
                    <GiftCardStatusBadge card={c} />
                  </span>
                </ListRow>
              ))}
            </ul>
          </>
        )}
      </ListCard>
    </div>
  );
}
