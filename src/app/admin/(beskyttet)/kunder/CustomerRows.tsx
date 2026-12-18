"use client";

import { Initials, ListHead, ListRow, StatusBadge } from "@/components/admin/page-kit";

// The rows in Admin → Kunder. A client component that gets only the data: drawn on the server as
// before, but the page sends the list once as data instead of as the whole markup a second time
// (half the size with a couple of hundred customers). The dates come ready from the server.

export interface CustomerRow {
  email: string;
  name: string;
  admin: boolean;
  member: boolean;
  /** «20. nov. 2026», or null without an account */
  created: string | null;
  lastLogin: string | null;
  orders: number;
  bookings: number;
  courses: number;
}

export type CountColumn = "orders" | "bookings" | "courses";

const COUNT_LABEL: Record<CountColumn, string> = { orders: "Ordrer", bookings: "Timer", courses: "Kurs" };

// By the number of count columns; Tailwind needs the whole class names
const COLS = [
  "grid-cols-[1fr_auto] sm:grid-cols-[1fr_8rem_5rem] md:grid-cols-[1fr_8rem_8rem_5rem]",
  "grid-cols-[1fr_auto] sm:grid-cols-[1fr_8rem_5rem_5rem] md:grid-cols-[1fr_8rem_8rem_5rem_5rem]",
  "grid-cols-[1fr_auto] sm:grid-cols-[1fr_8rem_5rem_5rem_5rem] md:grid-cols-[1fr_8rem_8rem_5rem_5rem_5rem]",
];

/** `counts`: the columns with a count, the first one also on the phone (ordrer, timer, kurs) */
export default function CustomerRows({ rows, counts = ["orders"] }: { rows: CustomerRow[]; counts?: CountColumn[] }) {
  const cols = COLS[Math.max(0, Math.min(counts.length, 3) - 1)];
  return (
    <>
      <ListHead cols={cols}>
        <span>Kunde</span>
        <span>Konto siden</span>
        <span className="hidden md:block">Sist innlogget</span>
        {counts.map((k) => (
          <span key={k} className="text-right">
            {COUNT_LABEL[k]}
          </span>
        ))}
      </ListHead>
      <ul>
        {rows.map((c) => (
          <ListRow key={c.email} cols={cols}>
            <span className="flex min-w-0 items-center gap-3">
              <Initials name={c.name} email={c.email} />
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-medium">{c.name || "—"}</span>
                  {c.admin && <StatusBadge tone="info">Admin</StatusBadge>}
                  {c.member && <StatusBadge tone="ok">Medlem</StatusBadge>}
                </span>
                <a href={`mailto:${c.email}`} className="block truncate text-xs text-muted-foreground hover:underline">
                  {c.email}
                </a>
              </span>
            </span>
            <span className="hidden text-muted-foreground sm:block">{c.created ?? <span className="text-foreground/50">Ingen konto</span>}</span>
            <span className="hidden text-muted-foreground md:block">{c.lastLogin ?? "—"}</span>
            {counts.map((k, i) => (
              <span key={k} className={`stat-number text-right text-[15px]${i > 0 ? " hidden sm:block" : ""}`}>
                {c[k] || "–"}
              </span>
            ))}
          </ListRow>
        ))}
      </ul>
    </>
  );
}
