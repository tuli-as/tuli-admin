"use client";

import Image from "next/image";
import Link from "@/components/admin/Link";
import { formatPrice } from "@/lib/utils";
import QuickStock from "./QuickStock";
import { EmptyState, ListHead, ListRow, StatusBadge } from "@/components/admin/page-kit";

// The rows in Admin → Produkter. A client component that gets only the data: drawn on the server as
// before, but the page sends the list once as data instead of as the whole markup a second time. The
// picture is one 56 px thumbnail (2 sizes for sharp screens), not 16 sizes up to 3840 px (2026-11-21).

export interface ProductRow {
  id: number;
  name: string;
  brand: string;
  image: string | null;
  priceOre: number;
  stock: number | null;
  variants: number;
  published: boolean;
  soldOut: boolean;
  low: boolean;
}

const COLS = "grid-cols-[1fr_auto] sm:grid-cols-[1fr_7rem_6.5rem_5.5rem]";

/** `none`: the shop has no products at all yet (not only none that match the search or filter) */
export default function ProductRows({ rows, none = false }: { rows: ProductRow[]; none?: boolean }) {
  if (none)
    return (
      <EmptyState>
        Ingen produkter ennå.{" "}
        <Link href="/admin/produkter/ny" className="font-medium underline underline-offset-2">
          Legg inn det første
        </Link>
        .
      </EmptyState>
    );
  if (rows.length === 0) return <EmptyState>Ingen produkter funnet.</EmptyState>;
  return (
    <>
      <ListHead cols={COLS}>
        <span>Produkt</span>
        <span className="pr-6 text-right">Lager</span>
        <span className="text-right">Pris</span>
        <span className="text-right">Status</span>
      </ListHead>
      <ul>
        {rows.map((p) => (
          <ListRow key={p.id} cols={COLS} className="py-3">
            <Link href={`/admin/produkter/${p.id}`} className="group flex min-w-0 items-center gap-3">
              <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border bg-white">
                {p.image && <Image src={p.image} alt="" width={48} height={48} className="h-full w-full object-cover" />}
              </div>
              <div className="min-w-0">
                <p className="truncate font-medium underline-offset-2 group-hover:underline">{p.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {p.brand}
                  {p.variants > 0 && ` · ${p.variants} ${p.variants === 1 ? "variant" : "varianter"}`}
                </p>
              </div>
            </Link>

            <div className="col-start-2 row-start-1 flex justify-end pr-6 sm:col-start-auto sm:row-start-auto">
              {p.variants > 0 ? (
                <Link href={`/admin/produkter/${p.id}`} className="text-xs text-muted-foreground hover:underline">
                  Per variant
                </Link>
              ) : (
                <QuickStock id={p.id} name={p.name} stock={p.stock} low={p.low} />
              )}
            </div>

            <span className="hidden text-right tabular-nums sm:block">
              {p.variants > 0 && <span className="text-muted-foreground">fra </span>}
              <span className="stat-number text-[15px]">{formatPrice(p.priceOre / 100)}</span>
            </span>

            <span className="hidden justify-end sm:flex">
              {!p.published ? (
                <StatusBadge tone="neutral">Skjult</StatusBadge>
              ) : p.soldOut ? (
                <StatusBadge tone="danger">Utsolgt</StatusBadge>
              ) : (
                <StatusBadge tone="ok">Aktiv</StatusBadge>
              )}
            </span>
          </ListRow>
        ))}
      </ul>
    </>
  );
}
