import CardName from "@/components/CardName";
import { formatPrice } from "@/lib/utils";

const dateFormat = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Oslo" });

interface Props {
  /** The business's name, on the card */
  brand: string;
  /** The business's own code format, shown before there is a code, e.g. «LINDE-XXXX-XXXX» */
  codeFormat?: string;
  amountOre: number;
  code?: string;
  recipientName?: string;
  message?: string;
  expiresAt?: Date | null;
}

/** The gift card itself: on the purchase page (preview), the card page and when printed */
export default function GiftCardVisual({ brand, codeFormat, amountOre, code, recipientName, message, expiresAt }: Props) {
  return (
    <div className="relative aspect-[1.586] w-full overflow-hidden rounded-3xl bg-footer p-6 text-footer-foreground shadow-lg md:p-8 print:shadow-none">
      <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full border border-footer-foreground/15" aria-hidden />
      <div className="pointer-events-none absolute -right-8 -top-32 h-64 w-64 rounded-full border border-footer-foreground/10" aria-hidden />
      <div className="flex h-full flex-col">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <CardName name={brand} className="text-3xl md:text-4xl" longClassName="text-base sm:text-xl md:text-2xl" />
            <p className="mt-1 text-[11px] uppercase tracking-[0.3em] text-footer-foreground/70">Gavekort</p>
          </div>
          <p className="font-serif text-3xl tabular-nums md:text-5xl">{formatPrice(amountOre / 100)}</p>
        </div>
        <div className="mt-auto">
          {recipientName && <p className="text-lg font-medium md:text-xl">Til {recipientName}</p>}
          {message && <p className="mt-1 line-clamp-2 text-sm italic text-footer-foreground/80">«{message}»</p>}
          <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-t border-footer-foreground/15 pt-3">
            {code ? (
              <p className="font-mono text-base tracking-[0.2em] md:text-lg">{code}</p>
            ) : (
              <p className="font-mono text-base tracking-[0.2em] text-footer-foreground/50">{codeFormat?.replace(/-XXXX-XXXX$/, "-••••-••••")}</p>
            )}
            {expiresAt && <p className="text-xs text-footer-foreground/70">Gyldig til {dateFormat.format(expiresAt)}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
