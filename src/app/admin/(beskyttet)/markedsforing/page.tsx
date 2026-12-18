import { redirect } from "next/navigation";
import { and, count, desc, eq, gte, isNotNull, isNull, lte, or } from "drizzle-orm";
import Link from "@/components/admin/Link";
import { ArrowRight, Coins, Mail, Megaphone, Users } from "lucide-react";
import { AttentionBox, Figures, PartCards, type OverviewPart } from "@/components/admin/overview";
import { PageHeader } from "@/components/admin/page-kit";
import { getDb, schema } from "@/db";
import { listAllCustomers, teamEmails } from "@/lib/admin/customers";
import { requireAdminPage } from "@/lib/auth/admin";
import { getTenant } from "@/lib/tenant/context";
import { CUSTOMER_PLUGINS } from "@/plugins/registry";

export const metadata = { title: "Markedsføring" };
export const dynamic = "force-dynamic";

const DAYS = 30;
const number = new Intl.NumberFormat("nb-NO");
const day = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "long", timeZone: "Europe/Oslo" });
/** The functions that give the business customers (as for Kunder in the menu) */
const HAS_CUSTOMERS = CUSTOMER_PLUGINS;

/**
 * Admin → Markedsføring (Ryan 2026-11-24): an overview like Nettside and Butikk. The customers, the club
 * and the newsletter in numbers, what is waiting (a newsletter not sent), and a card per part (Kunder,
 * Bonus, Nyhetsbrev; only those that are switched on). Only real numbers from the business's database.
 */
export default async function MarketingPage() {
  await requireAdminPage();
  const tenant = await getTenant();
  const m = tenant.modules;
  const customersOn = HAS_CUSTOMERS.some((k) => m[k]);
  if (!customersOn && !m.club && !m.newsletter) redirect("/admin");
  const db = getDb();
  const s = schema.newsletterSubscribers;
  const n = schema.newsletters;
  const since = new Date(new Date().getTime() - DAYS * 86_400_000);

  const c = schema.campaigns;
  // The dates are days (YYYY-MM-DD), inclusive, in Oslo
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Oslo" }).format(new Date());
  const [everyone, team, [subscribers], [drafts], [lastSent], [running]] = await Promise.all([
    customersOn ? listAllCustomers() : Promise.resolve([]),
    teamEmails(),
    m.newsletter ? db.select({ n: count() }).from(s).where(isNull(s.unsubscribedAt)) : Promise.resolve([{ n: 0 }]),
    m.newsletter ? db.select({ n: count() }).from(n).where(eq(n.status, "draft")) : Promise.resolve([{ n: 0 }]),
    m.newsletter
      ? db.select({ at: n.finishedAt }).from(n).where(and(eq(n.status, "sent"), isNotNull(n.finishedAt))).orderBy(desc(n.finishedAt)).limit(1)
      : Promise.resolve([]),
    // The campaigns that run now: on, and between their dates (or without them)
    m.campaigns
      ? db.select({ n: count() }).from(c).where(and(eq(c.published, true), or(eq(c.startsOn, ""), lte(c.startsOn, today)), or(eq(c.endsOn, ""), gte(c.endsOn, today))))
      : Promise.resolve([{ n: 0 }]),
  ]);
  // The business's own people are not counted as customers (as on Hjem)
  const customers = everyone.filter((c) => !team.includes(c.email.toLowerCase()));
  const fresh = customers.filter((c) => c.createdAt && c.createdAt >= since).length;
  const members = customers.filter((c) => c.member).length;

  const now_ = [
    drafts.n > 0 && { href: "/admin/nyhetsbrev", text: `${number.format(drafts.n)} ${drafts.n === 1 ? "nyhetsbrev er" : "nyhetsbrev er"} ikke sendt ennå` },
  ].filter((x): x is { href: string; text: string } => Boolean(x));

  const parts: (OverviewPart | false | undefined)[] = [
    customersOn && {
      href: "/admin/kunder",
      icon: Users,
      title: "Kunder",
      text: "Alle som har kjøpt, bestilt time eller laget en konto.",
      fact: `${number.format(customers.length)} ${customers.length === 1 ? "kunde" : "kunder"}, ${number.format(fresh)} nye siste ${DAYS} dager`,
    },
    m.club && {
      href: "/admin/bonus",
      icon: Coins,
      title: "Bonus",
      text: "Kundeklubben: bonus på det medlemmene kjøper.",
      fact: `${number.format(members)} ${members === 1 ? "medlem" : "medlemmer"}`,
    },
    m.newsletter && {
      href: "/admin/nyhetsbrev",
      icon: Mail,
      title: "Nyhetsbrev",
      text: "E-post til dem som har sagt ja til å få nyheter.",
      fact: `${number.format(subscribers.n)} ${subscribers.n === 1 ? "abonnent" : "abonnenter"} · ${lastSent?.at ? `sist sendt ${day.format(lastSent.at)}` : "ikke sendt ennå"}`,
    },
    // Kampanjer is under Markedsføring in the menu (Ryan 2026-11-28)
    m.campaigns && {
      href: "/admin/kampanjer",
      icon: Megaphone,
      title: "Kampanjer",
      text: "Tilbud i en periode, med kampanjeprisen ved siden av den vanlige.",
      fact: running.n > 0 ? `${number.format(running.n)} ${running.n === 1 ? "kampanje går" : "kampanjer går"} nå` : "Ingen kampanje går nå",
    },
  ];
  const shown = parts.filter((x): x is OverviewPart => Boolean(x));
  // What could bring the customers back and is not on yet, with the guide for it (Oversikt)
  const more = [
    !m.club && { href: "/admin/funksjoner/guide/faste-kunder-med-kundeklubb-og-nyhetsbrev", title: "Kundeklubb med bonus", text: "Medlemmene tjener bonus når de handler." },
    !m.newsletter && { href: "/admin/funksjoner/guide/faste-kunder-med-kundeklubb-og-nyhetsbrev", title: "Nyhetsbrev", text: "E-post til dem som vil høre fra dere." },
    !m.campaigns && { href: "/admin/funksjoner/guide/kampanjer-og-rabattkoder", title: "Kampanjer", text: "Tilbud i en periode, som vises på nettsiden." },
  ].filter((x): x is { href: string; title: string; text: string } => Boolean(x));

  const figures = [
    customersOn && { label: "Kunder", value: number.format(customers.length) },
    customersOn && { label: `Nye kunder, siste ${DAYS} dager`, value: number.format(fresh) },
    m.club && { label: "Medlemmer i kundeklubben", value: number.format(members) },
    m.newsletter && !m.club && { label: "Abonnenter på nyhetsbrevet", value: number.format(subscribers.n) },
  ].filter((x): x is { label: string; value: string } => Boolean(x));

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Markedsføring" summary="Kundene, kundeklubben, nyhetsbrevet og kampanjene, på ett sted." />
      <div className="space-y-8">
        {m.newsletter && <AttentionBox items={now_} calm="Ingen nyhetsbrev venter på å bli sendt." />}
        {figures.length > 0 && <Figures label="Kundene i tall" items={figures} />}
        <PartCards id="deler" title="Kunder og utsendelser" parts={shown} />
        {more.length > 0 && (
          <section aria-labelledby="mer">
            <h2 id="mer" className="mb-3 text-lg">
              Få kundene tilbake
            </h2>
            <ul className="grid gap-3 sm:grid-cols-3">
              {more.map((x) => (
                <li key={x.title}>
                  <Link href={x.href} className="group flex h-full flex-col rounded-[22px] border border-dashed border-foreground/15 p-4 transition-colors hover:border-primary/40 hover:bg-white/40">
                    <span className="font-semibold">{x.title}</span>
                    <span className="mt-0.5 text-sm text-foreground/65">{x.text}</span>
                    <span className="mt-auto inline-flex items-center gap-1 pt-3 text-sm font-medium text-primary">
                      Se guiden <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
