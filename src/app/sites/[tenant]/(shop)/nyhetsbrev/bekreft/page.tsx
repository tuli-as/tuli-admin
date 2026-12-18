import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { readConfirm } from "@/lib/newsletter";
import { confirmAction } from "./actions";
import { visitorPage } from "@/lib/tenant/visitors";

export const metadata: Metadata = { title: "Bekreft påmeldingen", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

interface Props {
  searchParams: Promise<{ e?: string; k?: string; x?: string; t?: string; ferdig?: string; feil?: string }>;
}

// The link in the e-mail after signing up for the newsletter (src/lib/newsletter.ts). Confirming with a button (not on
// opening the link) stops e-mail scanners that open every link from signing people up.
async function ConfirmPage({ searchParams }: Props) {
  const q = await searchParams;
  const confirmed = q.ferdig || q.feil ? null : await readConfirm(q);

  return (
    <div className="container mx-auto px-4 py-20 md:py-28">
      <div className="mx-auto max-w-md text-center">
        {q.ferdig ? (
          <>
            <CheckCircle2 className="mx-auto h-12 w-12 text-primary" aria-hidden />
            <h1 className="mt-5 font-serif text-4xl font-normal tracking-tight">Du er påmeldt</h1>
            <p className="mt-3 text-foreground/75">Takk! Du får nyhetsbrevet vårt på e-post. Du kan melde deg av med lenken nederst i hvert nyhetsbrev.</p>
            <Button asChild variant="outline" className="mt-8 rounded-full">
              <Link href="/">Til forsiden</Link>
            </Button>
          </>
        ) : confirmed ? (
          <>
            <MailCheck className="mx-auto h-12 w-12 text-primary" aria-hidden />
            <h1 className="mt-5 font-serif text-4xl font-normal tracking-tight">Bekreft påmeldingen</h1>
            <p className="mt-3 text-foreground/75">
              <span className="font-medium text-foreground">{confirmed.email}</span> får da nyhetsbrevet vårt på e-post.
            </p>
            <form action={confirmAction} className="mt-8">
              {(["e", "k", "x", "t"] as const).map((key) => (
                <input key={key} type="hidden" name={key} value={q[key] ?? ""} />
              ))}
              <Button type="submit" size="lg" className="rounded-full px-8">
                Bekreft
              </Button>
            </form>
          </>
        ) : (
          <>
            <h1 className="font-serif text-4xl font-normal tracking-tight">Lenken virker ikke</h1>
            <p className="mt-3 text-foreground/75">
              Den kan være for gammel (den virker i 7 dager) eller ikke helt riktig kopiert. Meld deg på igjen på{" "}
              <Link href="/" className="underline underline-offset-2">
                forsiden
              </Link>
              , så får du en ny.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

export default visitorPage(ConfirmPage);
