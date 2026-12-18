import CustomersWithoutClub from "./CustomersWithoutClub";
import { hasModule } from "@/lib/tenant/context";
import { Download, Users } from "lucide-react";
import { getAdminEmails, requireAdminPage } from "@/lib/auth/admin";
import { countNewCustomers, listAllCustomers } from "@/lib/admin/customers";
import { EmptyState, FilterTabs, ListCard, PageAction, PageHeader, SearchField, Toolbar } from "@/components/admin/page-kit";
import CustomerRows, { type CountColumn } from "./CustomerRows";

export const metadata = { title: "Kunder" };

interface Props {
  searchParams: Promise<{ q?: string; vis?: string }>;
}

const dateFormat = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short", year: "numeric" });

export default async function AdminCustomersPage({ searchParams }: Props) {
  // Without the customer club: customers from the orders, and the newsletter sign-ups
  if (!(await hasModule("club"))) return <CustomersWithoutClub searchParams={searchParams as never} />;
  await requireAdminPage();
  const { q, vis } = await searchParams;
  const [all, adminEmails, shop, booking, courses] = await Promise.all([listAllCustomers(), getAdminEmails(), hasModule("shop"), hasModule("booking"), hasModule("courses")]);
  // Timer and Kurs with those modules; Ordrer as before, unless there is no shop and no orders
  const counts: CountColumn[] = [
    ...(shop || all.some((c) => c.orders > 0) || !(booking || courses) ? (["orders"] as const) : []),
    ...(booking ? (["bookings"] as const) : []),
    ...(courses ? (["courses"] as const) : []),
  ];
  const onlyMembers = vis === "medlemmer";

  const memberCount = all.filter((c) => c.member).length;
  const newCount = countNewCustomers(all);

  const query = q?.trim().toLowerCase();
  const customers = all
    .filter((c) => !onlyMembers || c.member)
    .filter((c) => !query || c.name.toLowerCase().includes(query) || c.email.toLowerCase().includes(query))
    // Newest accounts first, then the rest by name
    .sort(
      (a, b) =>
        (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0) ||
        (a.name || a.email).localeCompare(b.name || b.email, "nb")
    );

  const tabHref = (value: string) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (value) params.set("vis", value);
    const qs = params.toString();
    return qs ? `/admin/kunder?${qs}` : "/admin/kunder";
  };

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Kunder"
        summary={`${all.length} kunder · ${memberCount} medlemmer · ${newCount} nye siste 30 dager`}
        actions={
          memberCount > 0 && (
            <PageAction href="/admin/kunder/medlemmer.csv" external>
              <Download className="h-4 w-4" aria-hidden /> Last ned medlemsliste
            </PageAction>
          )
        }
      />

      <Toolbar>
        <SearchField placeholder="Søk på navn eller e-post" label="Søk i kunder" defaultValue={q} keep={{ vis }} />
        <FilterTabs
          label="Vis kunder"
          items={[
            { href: tabHref(""), label: "Alle", active: !onlyMembers },
            { href: tabHref("medlemmer"), label: "Medlemmer", active: onlyMembers },
          ]}
        />
      </Toolbar>

      <ListCard>
        {customers.length === 0 ? (
          <EmptyState icon={Users}>{query ? "Ingen kunder funnet." : onlyMembers ? "Ingen medlemmer ennå." : "Ingen kunder ennå."}</EmptyState>
        ) : (
          <CustomerRows
            rows={customers.map((c) => ({
              email: c.email,
              name: c.name,
              admin: adminEmails.has(c.email.toLowerCase()),
              member: c.member,
              created: c.createdAt ? dateFormat.format(c.createdAt) : null,
              lastLogin: c.lastLoginAt ? dateFormat.format(c.lastLoginAt) : null,
              orders: c.orders,
              bookings: c.bookings,
              courses: c.courses,
            }))}
            counts={counts}
          />
        )}
      </ListCard>
      <p className="mt-4 text-xs text-muted-foreground">
        {booking || courses
          ? "«Ingen konto» betyr at kunden har handlet, bestilt eller meldt seg på hos dere, men ikke har laget konto her ennå."
          : "«Ingen konto» betyr at kunden har handlet eller meldt seg på nyhetsbrevet tidligere, men ikke har laget konto her ennå."}{" "}
        Medlemslisten kan importeres i et e-postverktøy for nyhetsbrev.
      </p>
    </div>
  );
}
