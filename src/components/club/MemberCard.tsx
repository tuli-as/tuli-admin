import CardName from "@/components/CardName";
import { siteConstants } from "@/lib/tenant/site-constants";

const monthYear = new Intl.DateTimeFormat("nb-NO", { month: "long", year: "numeric", timeZone: "Europe/Oslo" });

/** Digital membership card: shown in the clinic to get the member prices */
export default async function MemberCard({ name, since }: { name: string; since: Date }) {
  const { BRAND_NAME, CLUB_NAME, CLUB_WELCOME_CODE } = await siteConstants();
  return (
    <div className="relative overflow-hidden rounded-3xl bg-footer p-6 text-footer-foreground shadow-md md:p-7">
      <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full border border-footer-foreground/15" aria-hidden />
      <div className="pointer-events-none absolute -right-6 -top-24 h-48 w-48 rounded-full border border-footer-foreground/10" aria-hidden />
      <CardName name={BRAND_NAME} className="text-3xl" longClassName="text-2xl" />
      <p className="mt-1 text-[11px] uppercase tracking-[0.3em] text-footer-foreground/70">{CLUB_NAME}</p>
      <div className="mt-10 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-lg font-medium">{name}</p>
          <p className="text-sm text-footer-foreground/70">Medlem siden {monthYear.format(since)}</p>
        </div>
        <div className="text-right">
          <p className="text-[11px] uppercase tracking-[0.2em] text-footer-foreground/70">Første nettordre</p>
          <p className="font-mono text-lg tracking-widest">{CLUB_WELCOME_CODE}</p>
        </div>
      </div>
    </div>
  );
}
