import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { getBookingByPublicId } from "../../../../lib/data";
import { syncPaidSession } from "@/lib/stripe/checkout";
import { siteConstants } from "@/lib/tenant/site-constants";
import { formatPrice } from "@/lib/utils";
import { payFee } from "./actions";

// The payment link in the fee e-mail (no-show or late cancellation). Anyone with the link can pay;
// it shows only the treatment, the time and the amount.


export const metadata: Metadata = { title: "Betal gebyr", robots: { index: false, follow: false } };

const when = new Intl.DateTimeFormat("nb-NO", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Oslo" });

export default async function FeePage({ searchParams }: { searchParams: Promise<{ id?: string; betaling?: string }> }) {
  const { id = "", betaling } = await searchParams;
  if (betaling?.startsWith("cs_")) await syncPaidSession(betaling).catch((error) => console.error("[booking] fee sync failed", { error: String(error) }));
  const [b, { PHONE }] = await Promise.all([getBookingByPublicId(id), siteConstants()]);

  return (
    <div className="container mx-auto px-4 py-12 md:py-16">
      <div className="mx-auto max-w-lg rounded-2xl border bg-card p-6 shadow-sm md:p-8">
        {!b || b.feeOre <= 0 ? (
          <>
            <h1 className="font-serif text-4xl">Ingen gebyr å betale</h1>
            <p className="mt-3 text-foreground/70">Fant ikke noe gebyr for denne lenken. Ta kontakt på {PHONE} hvis du har spørsmål.</p>
          </>
        ) : b.feePaidAt ? (
          <>
            <h1 className="font-serif text-4xl">Takk, gebyret er betalt</h1>
            <p className="mt-3 text-foreground/70">
              {formatPrice(b.feeOre / 100)} for {b.serviceName}, {when.format(b.startsAt)}.
            </p>
          </>
        ) : (
          <>
            <h1 className="font-serif text-4xl">Betal gebyr</h1>
            <p className="mt-3 text-foreground/70">
              {b.status === "no_show" ? "Du kom ikke til timen" : "Timen ble avbestilt for sent"}: {b.serviceName}, {when.format(b.startsAt)}.
            </p>
            <p className="mt-4 font-serif text-3xl tabular-nums">{formatPrice(b.feeOre / 100)}</p>
            <form action={payFee} className="mt-6">
              <input type="hidden" name="id" value={b.publicId} />
              <Button type="submit" size="lg" className="w-full rounded-full">
                Betal med kort
              </Button>
            </form>
            <p className="mt-4 text-sm text-foreground/60">Mener du at dette er feil? Ring {PHONE} eller svar på e-posten.</p>
          </>
        )}
      </div>
    </div>
  );
}
