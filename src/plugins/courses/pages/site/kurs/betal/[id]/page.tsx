import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getCustomer } from "@/lib/auth/customer";
import { getSignupByPublicId } from "../../../../../api/data";
import { formatPrice } from "@/lib/utils";
import CourseActionForm from "../../CourseActionForm";
import { payOfferAction } from "../../actions";

// The link in the e-mail when a seat from the waitlist is free (docs/kurs.md): pay, and it is yours
export const metadata: Metadata = { title: "Ledig plass", robots: { index: false, follow: false } };

const until = new Intl.DateTimeFormat("nb-NO", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Oslo" });

export default async function PayOfferPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const signup = await getSignupByPublicId(id);
  const customer = await getCustomer();
  const open = signup?.status === "offered" && (!signup.offerExpiresAt || signup.offerExpiresAt > new Date());
  return (
    <div className="container mx-auto px-4 py-12 md:py-16">
      <div className="mx-auto max-w-md rounded-2xl border bg-card p-6 shadow-sm">
        {!signup || !open ? (
          <>
            <h1 className="font-serif text-3xl">Tilbudet gjelder ikke lenger</h1>
            <p className="mt-2 text-sm text-foreground/70">Plassen er gitt videre, eller fristen har gått ut.</p>
            <Link href="/kurs" className="mt-4 inline-block text-sm underline">Se kursene</Link>
          </>
        ) : (
          <>
            <h1 className="font-serif text-3xl">En plass er ledig til deg</h1>
            <p className="mt-2 font-medium">{signup.courseTitle}</p>
            {signup.offerExpiresAt && <p className="mt-1 text-sm text-foreground/70">Vi holder plassen til {until.format(signup.offerExpiresAt)}.</p>}
            <div className="mt-5">
              {customer ? (
                <CourseActionForm action={payOfferAction} submit={`Betal ${formatPrice(signup.priceOre / 100)}`}>
                  <input type="hidden" name="publicId" value={signup.publicId} />
                </CourseActionForm>
              ) : (
                <Button asChild size="lg" className="w-full rounded-full">
                  <Link href={`/konto/logg-inn?neste=${encodeURIComponent(`/kurs/betal/${signup.publicId}`)}`}>Logg inn for å betale</Link>
                </Button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
