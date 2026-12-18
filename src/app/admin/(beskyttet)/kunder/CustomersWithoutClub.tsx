import Link from "@/components/admin/Link";
import { FilterTabs, PageAction, PageHeader, SearchField, StatusBadge, Toolbar } from "@/components/admin/page-kit";
import { Download } from "lucide-react";
import { requireAdminPage } from "@/lib/auth/admin";
import { countNewCustomers, listCustomers, type Customer } from "@/lib/admin/buyers";
import { formatPrice } from "@/lib/utils";
import { removeFromNewsletter } from "./actions";
import { listBookingCustomers, type BookingCustomer } from "@/lib/admin/customers";
import { hasModule } from "@/lib/tenant/context";

const dateFormat = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Oslo" });

/** A customer with the appointments and course seats they have booked */
type Row = Customer & { bookings: number; courses: number; bookedAt: Date | null };

/**
 * The buyers and subscribers, with those who booked an appointment or signed up for a course (simulering
 * 2026-11-29, F3), one row per e-mail. Unchanged, in the same order, when nobody has.
 */
function withBookings(customers: Customer[], booked: BookingCustomer[]): Row[] {
  const rows: Row[] = customers.map((c) => ({ ...c, bookings: 0, courses: 0, bookedAt: null }));
  if (!booked.length) return rows;
  const byEmail = new Map(rows.map((r) => [r.email.toLowerCase(), r]));
  for (const b of booked) {
    const row = byEmail.get(b.email);
    if (row) {
      row.bookings = b.bookings;
      row.courses = b.courses;
      row.bookedAt = b.lastAt;
      if (b.firstAt < row.since) row.since = b.firstAt;
      row.name ||= b.name;
      row.phone ||= b.phone;
    } else {
      rows.push({ email: b.email, name: b.name, phone: b.phone, city: "", orders: 0, spentOre: 0, since: b.firstAt, lastOrderAt: null, newsletter: false, unsubscribed: false, bookings: b.bookings, courses: b.courses, bookedAt: b.lastAt });
    }
  }
  // Newest activity first: a purchase or a booking, or the sign-up
  const last = (r: Row) => Math.max(r.lastOrderAt?.getTime() ?? 0, r.bookedAt?.getTime() ?? 0) || r.since.getTime();
  return rows.sort((a, b) => last(b) - last(a));
}

const TABS: { value: string; label: string; match: (c: Row) => boolean; module?: "booking" | "courses" }[] = [
  { value: "", label: "Alle", match: () => true },
  { value: "kjopt", label: "Har handlet", match: (c) => c.orders > 0 },
  { value: "timer", label: "Har bestilt time", match: (c) => c.bookings > 0, module: "booking" },
  { value: "kurs", label: "Kurs", match: (c) => c.courses > 0, module: "courses" },
  { value: "nyhetsbrev", label: "Nyhetsbrev", match: (c) => c.newsletter },
];

/** Admin → Kunder for a business without the customer club (modules.club) */
export default async function CustomersWithoutClub({ searchParams }: { searchParams: Promise<{ q?: string; vis?: string }> }) {
  await requireAdminPage();
  const { q, vis = "" } = await searchParams;
  const [base, booked, booking, courses] = await Promise.all([listCustomers(), listBookingCustomers(), hasModule("booking"), hasModule("courses")]);
  const all = withBookings(base, booked);
  const on = { booking, courses };
  const tabs = TABS.filter((t) => !t.module || on[t.module]);
  const tab = tabs.find((t) => t.value === vis) ?? tabs[0];
  const columns = 5 + (booking ? 1 : 0) + (courses ? 1 : 0);
  const buyers = all.filter((c) => c.orders > 0).length;
  const subscribers = all.filter((c) => c.newsletter).length;
  const newCount = countNewCustomers(all);

  const query = q?.trim().toLowerCase();
  const customers = all
    .filter(tab.match)
    .filter((c) => !query || [c.name, c.email, c.phone, c.city].some((f) => f.toLowerCase().includes(query)));

  const tabHref = (value: string) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (value) params.set("vis", value);
    const qs = params.toString();
    return qs ? `/admin/kunder?${qs}` : "/admin/kunder";
  };

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Kunder"
        summary={[
          `${all.length} kunder`,
          `${buyers} har handlet`,
          booking && `${all.filter((c) => c.bookings > 0).length} har bestilt time`,
          courses && `${all.filter((c) => c.courses > 0).length} på kurs`,
          `${subscribers} på nyhetsbrevet`,
          `${newCount} nye siste 30 dager`,
        ]
          .filter(Boolean)
          .join(" · ")}
        actions={
          subscribers > 0 && (
            <PageAction href="/admin/kunder/nyhetsbrev.csv" external>
              <Download className="h-4 w-4" aria-hidden /> Last ned nyhetsbrevlisten
            </PageAction>
          )
        }
      />

      <Toolbar>
        <SearchField placeholder="Navn, e-post, telefon eller sted" label="Søk i kunder" defaultValue={q} keep={{ vis }} />
        <FilterTabs label="Vis kunder" items={tabs.map((t) => ({ href: tabHref(t.value), label: t.label, active: tab.value === t.value }))} />
      </Toolbar>

      <div className="glass-kort rounded-[22px] overflow-hidden">
        <table className="w-full text-sm">
          <thead className="border-b text-left text-[13px] text-muted-foreground">
            <tr>
              <th className="px-5 py-3 font-medium">Kunde</th>
              <th className="hidden px-5 py-3 font-medium md:table-cell">Sted</th>
              <th className="hidden px-5 py-3 font-medium sm:table-cell">Sist handlet</th>
              {booking && <th className="px-5 py-3 text-right font-medium">Timer</th>}
              {courses && <th className="px-5 py-3 text-right font-medium">Kurs</th>}
              <th className="px-5 py-3 text-right font-medium">Ordrer</th>
              <th className="px-5 py-3 text-right font-medium">Totalt</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {customers.map((c) => (
              <tr key={c.email}>
                <td className="px-4 py-3">
                  <p className="font-medium">
                    {c.orders > 0 ? (
                      <Link href={`/admin/ordrer?q=${encodeURIComponent(c.email)}`} className="underline-offset-2 hover:underline">
                        {c.name || "—"}
                      </Link>
                    ) : (
                      c.name || <span className="font-normal text-foreground/50">Uten navn</span>
                    )}
                    {c.newsletter && <StatusBadge tone="ok" className="ml-2">Nyhetsbrev</StatusBadge>}
                    {c.unsubscribed && <StatusBadge tone="neutral" className="ml-2">Meldt av</StatusBadge>}
                  </p>
                  <span className="block break-all text-foreground/70">
                    <a href={`mailto:${c.email}`} className="hover:underline">
                      {c.email}
                    </a>
                    {c.phone && <span className="text-foreground/50"> · {c.phone}</span>}
                  </span>
                  {c.newsletter && (
                    <form action={removeFromNewsletter} className="mt-1">
                      <input type="hidden" name="email" value={c.email} />
                      <button type="submit" className="text-xs text-foreground/55 underline-offset-2 hover:text-danger hover:underline">
                        Meld av nyhetsbrevet
                      </button>
                    </form>
                  )}
                </td>
                <td className="hidden px-4 py-3 text-foreground/75 md:table-cell">{c.city || "—"}</td>
                <td className="hidden px-4 py-3 text-foreground/75 sm:table-cell">
                  {c.lastOrderAt ? (
                    dateFormat.format(c.lastOrderAt)
                  ) : c.bookedAt ? (
                    <span className="text-foreground/50">Bestilt {dateFormat.format(c.bookedAt)}</span>
                  ) : (
                    <span className="text-foreground/50">Påmeldt {dateFormat.format(c.since)}</span>
                  )}
                </td>
                {booking && <td className="px-4 py-3 text-right tabular-nums text-foreground/75">{c.bookings || "—"}</td>}
                {courses && <td className="px-4 py-3 text-right tabular-nums text-foreground/75">{c.courses || "—"}</td>}
                <td className="px-4 py-3 text-right tabular-nums text-foreground/75">{c.orders || "—"}</td>
                <td className="px-4 py-3 text-right font-medium tabular-nums">{c.spentOre ? formatPrice(Math.round(c.spentOre / 100)) : "—"}</td>
              </tr>
            ))}
            {customers.length === 0 && (
              <tr>
                <td colSpan={columns} className="px-4 py-10 text-center text-foreground/70">
                  {query ? "Ingen kunder funnet." : "Ingen kunder her ennå."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-xs text-muted-foreground">
        Kundelisten er laget ut fra betalte ordrer
        {booking || courses ? `, ${[booking && "bestilte timer", courses && "påmeldinger til kurs"].filter(Boolean).join(", ")}` : ""} og påmeldinger til
        nyhetsbrevet, én rad per e-postadresse. Kansellerte ordrer er ikke med.
        Nyhetsbrevlisten kan lastes ned og importeres i et e-postverktøy.
      </p>
    </div>
  );
}
