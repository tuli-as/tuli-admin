import Link from "@/components/admin/Link";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";

// The shared pieces of the admin pages (Ryan 2026-11-21), so every page looks the same: the top (title,
// a short line of numbers and the buttons on the right), «Venter på deg» with only what is waiting, the
// search and filters in one row, the list in one card with column headings in plain words, status with
// a dot and a fixed colour, and numbers as on Oversikt. No hooks and no server code, so both server and
// client pages can use them (an order's status is in OrderStatus.tsx: it needs the order rules).

/** The top of a page: title, a short line under it, and buttons at the top right */
export function PageHeader({
  title,
  summary,
  actions,
  back,
  className,
}: {
  title: React.ReactNode;
  summary?: React.ReactNode;
  actions?: React.ReactNode;
  /** A link back, above the title */
  back?: { href: string; label: string };
  className?: string;
}) {
  return (
    <div className={cn("mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4", className)}>
      <div className="min-w-0 flex-[1_1_20rem]">
        {back && (
          <Link href={back.href} className="mb-2 inline-flex text-sm text-muted-foreground hover:text-foreground">
            ← {back.label}
          </Link>
        )}
        <h1 className="text-3xl md:text-4xl">{title}</h1>
        {summary && <p className="mt-1 text-sm text-muted-foreground">{summary}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** The button colours on a link (globals.css, «Knappene»: which colour is for what) */
const BUTTON_TONES = {
  green: "knapp knapp-gronn bg-[#287351] text-[#fffefa]",
  yellow: "knapp knapp-gul bg-[#FFEC9E] text-[#3d3200]",
  blue: "knapp knapp-bla bg-[#2f62a3] text-white",
  orange: "knapp knapp-oransje bg-[#d9731f] text-white",
  red: "knapp knapp-rod bg-destructive text-white",
} as const;

/** A round button at the top right (outline, blue for the main action, or one of the other colours) */
export function PageAction({
  href,
  children,
  primary = false,
  tone,
  external = false,
}: {
  href: string;
  children: React.ReactNode;
  primary?: boolean;
  tone?: keyof typeof BUTTON_TONES;
  external?: boolean;
}) {
  const className = cn(
    "inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
    tone ? BUTTON_TONES[tone] : primary ? "bg-primary text-primary-foreground hover:bg-primary/90" : "border bg-card hover:border-primary/40"
  );
  return external ? (
    <a href={href} className={className}>
      {children}
    </a>
  ) : (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}

export interface Attention {
  n: number;
  label: string;
  href: string;
  /** Needs attention soon (sold out, low stock): yellow */
  warn?: boolean;
  title?: string;
}

/** «Venter på deg»: what is waiting, only what is above 0; nothing when nothing is */
export function AttentionChips({ items, heading, className }: { items: Attention[]; heading?: string; className?: string }) {
  const shown = items.filter((x) => x.n > 0);
  if (!shown.length) return null;
  return (
    <section aria-label={heading ?? "Venter på deg"} className={cn("mb-5", className)}>
      {heading && <h2 className="mb-3 text-[15px]">{heading}</h2>}
      <ul className="flex flex-wrap gap-2 text-sm">
        {shown.map((x) => (
          <li key={x.href + x.label}>
            <Link
              href={x.href}
              title={x.title}
              className={cn(
                "flex items-center gap-2 rounded-full border px-4 py-2 transition-colors",
                x.warn ? "border-warn-line bg-warn-soft text-warn hover:border-warn" : "bg-card hover:border-primary/40"
              )}
            >
              <span className="stat-number text-base">{x.n}</span> {x.label} <span aria-hidden>→</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The row with search and filters (and anything at the end, such as a count or a download) */
export function Toolbar({ children, end }: { children: React.ReactNode; end?: React.ReactNode }) {
  return (
    <div className="mb-3 flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center">
      {children}
      {end && <div className="text-sm text-muted-foreground md:ml-auto">{end}</div>}
    </div>
  );
}

/** Search that sends ?q= (and keeps the other choices in hidden fields) */
export function SearchField({
  placeholder,
  label,
  defaultValue,
  keep,
  className,
}: {
  placeholder: string;
  label: string;
  defaultValue?: string;
  /** Other choices in the address to keep when searching */
  keep?: Record<string, string | undefined>;
  className?: string;
}) {
  return (
    <form className={cn("relative md:w-72", className)} role="search">
      {Object.entries(keep ?? {}).map(([name, value]) => (value ? <input key={name} type="hidden" name={name} value={value} /> : null))}
      <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <input
        name="q"
        defaultValue={defaultValue}
        type="search"
        placeholder={placeholder}
        aria-label={label}
        className="glass-pille h-10 w-full rounded-full pl-10 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
      />
    </form>
  );
}

/** Filters as one group: the chosen one green */
export function FilterTabs({ items, label }: { items: { href: string; label: string; active: boolean }[]; label: string }) {
  return (
    <nav aria-label={label} className="glass-rad flex max-w-full gap-1 overflow-x-auto rounded-full p-1 text-sm [scrollbar-width:none]">
      {items.map((f) => (
        <Link
          key={f.href}
          href={f.href}
          aria-current={f.active ? "page" : undefined}
          className={cn(
            "shrink-0 rounded-full px-3.5 py-1.5 transition-colors",
            f.active ? "bg-primary font-medium text-primary-foreground" : "text-foreground/75 hover:bg-secondary hover:text-foreground"
          )}
        >
          {f.label}
        </Link>
      ))}
    </nav>
  );
}

/** The card a list lives in */
export function ListCard({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("glass-kort rounded-[22px] overflow-hidden", className)}>{children}</div>;
}

/** Column headings in plain words; `cols` is the same grid as the rows (hidden on phones) */
export function ListHead({ cols, children }: { cols: string; children: React.ReactNode }) {
  return <div className={cn("hidden gap-4 border-b px-5 py-3 text-[13px] font-medium text-muted-foreground sm:grid", cols)}>{children}</div>;
}

/** One row; a link when it has `href` */
export function ListRow({ cols, href, children, className }: { cols: string; href?: string; children: React.ReactNode; className?: string }) {
  const classes = cn("grid items-center gap-x-4 gap-y-1 px-5 py-3.5 text-sm", cols, href && "transition-colors hover:bg-secondary/50", className);
  return (
    <li className="border-b last:border-b-0">
      {href ? (
        <Link href={href} className={classes}>
          {children}
        </Link>
      ) : (
        <div className={classes}>{children}</div>
      )}
    </li>
  );
}

/** When a list is empty */
export function EmptyState({ icon: Icon, children }: { icon?: React.ComponentType<{ className?: string }>; children: React.ReactNode }) {
  return (
    <div className="px-5 py-14 text-center text-sm text-muted-foreground">
      {Icon && <Icon className="mx-auto mb-3 h-7 w-7 text-primary" aria-hidden />}
      {children}
    </div>
  );
}

export type Tone = "ok" | "warn" | "danger" | "neutral" | "info";

const TONES: Record<Tone, string> = {
  ok: "bg-ok-soft text-ok",
  warn: "bg-warn-soft text-warn",
  danger: "bg-danger-soft text-danger",
  neutral: "bg-secondary text-muted-foreground",
  info: "bg-info-soft text-info",
};

/** Status with a dot: green done, yellow waiting on the business, red cancelled, grey neutral */
export function StatusBadge({ tone, children, className }: { tone: Tone; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium", TONES[tone], className)}>
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" aria-hidden />
      {children}
    </span>
  );
}

/** Numbers side by side in one card, as on Oversikt: two columns on phones, one row on wide screens */
export function StatGroup({ items, className }: { items: { label: string; value: string; note?: React.ReactNode }[]; className?: string }) {
  return (
    // The lines between the numbers are the card's own colour showing through 1 px gaps, so they are
    // whole in both layouts; an odd last number fills the row on phones
    <section
      aria-label="Sammendrag"
      className={cn("grid grid-cols-2 gap-3 md:grid-flow-col md:auto-cols-fr md:grid-cols-none", className)}
    >
      {items.map((s) => (
        <div key={s.label} className="glass-kort rounded-[20px] px-5 py-4 max-md:[&:last-child:nth-child(odd)]:col-span-2">
          <p className="text-sm text-muted-foreground">{s.label}</p>
          <p className="mt-1 stat-number text-3xl">{s.value}</p>
          {s.note && <p className="mt-0.5 text-xs text-muted-foreground">{s.note}</p>}
        </div>
      ))}
    </section>
  );
}

/** Round initials for a person */
export function Initials({ name, email }: { name: string; email: string }) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = (words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0]?.[0] ?? email[0] ?? "?")).toUpperCase();
  return (
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent text-xs font-semibold text-accent-foreground" aria-hidden>
      {letters}
    </span>
  );
}
