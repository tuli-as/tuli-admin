import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, MailX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isValidUnsubscribe } from "@/lib/newsletter";
import { siteConstants } from "@/lib/tenant/site-constants";
import { unsubscribeAction } from "./actions";
import { visitorPage } from "@/lib/tenant/visitors";

export const metadata: Metadata = { title: "Meld deg av nyhetsbrevet", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

interface Props {
  searchParams: Promise<{ e?: string; t?: string; ferdig?: string; feil?: string }>;
}

// Confirming with a button (not on opening the link) stops e-mail scanners that open every link
// from unsubscribing people by accident.
async function UnsubscribePage({ searchParams }: Props) {
  const { CLUB_NAME } = await siteConstants();
  const { e = "", t = "", ferdig, feil } = await searchParams;
  const valid = Boolean(e && t && await isValidUnsubscribe(e, t));

  return (
    <div className="container mx-auto px-4 py-20 md:py-28">
      <div className="mx-auto max-w-md text-center">
        {ferdig ? (
          <>
            <CheckCircle2 className="mx-auto h-12 w-12 text-primary" aria-hidden />
            <h1 className="mt-5 font-serif text-4xl font-normal tracking-tight">Du er meldt av</h1>
            <p className="mt-3 text-foreground/75">
              Du får ikke flere nyhetsbrev fra oss, og er ikke lenger medlem i {CLUB_NAME}. Ombestemmer du deg, kan du melde deg inn igjen når
              du vil.
            </p>
            <Button asChild variant="outline" className="mt-8 rounded-full">
              <Link href="/kundeklubb">Til kundeklubben</Link>
            </Button>
          </>
        ) : valid ? (
          <>
            <MailX className="mx-auto h-12 w-12 text-primary" aria-hidden />
            <h1 className="mt-5 font-serif text-4xl font-normal tracking-tight">Meld deg av nyhetsbrevet?</h1>
            <p className="mt-3 text-foreground/75">
              <span className="font-medium text-foreground">{e}</span> får da ikke flere nyhetsbrev, og meldes ut av {CLUB_NAME}.
            </p>
            <form action={unsubscribeAction} className="mt-8">
              <input type="hidden" name="e" value={e} />
              <input type="hidden" name="t" value={t} />
              <Button type="submit" size="lg" className="rounded-full px-8">
                Meld meg av
              </Button>
            </form>
          </>
        ) : (
          <>
            <h1 className="font-serif text-4xl font-normal tracking-tight">{feil ? "Noe gikk galt" : "Ugyldig lenke"}</h1>
            <p className="mt-3 text-foreground/75">
              Lenken ser ikke riktig ut. Har du konto, kan du melde deg ut under{" "}
              <Link href="/konto" className="underline underline-offset-2">
                Min konto
              </Link>
              , eller svar på nyhetsbrevet, så hjelper vi deg.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

export default visitorPage(UnsubscribePage);
