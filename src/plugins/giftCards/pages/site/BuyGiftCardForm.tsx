"use client";

import { useActionState, useState } from "react";
import { Gift, Loader2, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import GiftCardVisual from "../../components/GiftCardVisual";
import { cn, formatPrice } from "@/lib/utils";
import { giftCardBonusOre, giftCardBonusText, type GiftCardBonusRule } from "../../lib/bonus";
import { buyGiftCard } from "./actions";

const inputClass =
  "h-11 w-full rounded-xl border bg-background px-4 text-[15px] focus:outline-none focus:ring-2 focus:ring-ring";

export default function BuyGiftCardForm({
  brand,
  codeFormat,
  bonus = null,
  limits,
}: {
  brand: string;
  /** E.g. «LINDE-XXXX-XXXX» */
  codeFormat: string;
  bonus?: GiftCardBonusRule | null;
  /** The business's amounts to pick from, and its lowest and highest amount (kr) */
  limits: { GIFT_CARD_AMOUNTS: number[]; GIFT_CARD_MIN: number; GIFT_CARD_MAX: number };
}) {
  const { GIFT_CARD_AMOUNTS, GIFT_CARD_MIN, GIFT_CARD_MAX } = limits;
  const [state, action, pending] = useActionState(buyGiftCard, {});
  const [amount, setAmount] = useState(1000);
  const [custom, setCustom] = useState(false);
  const [recipient, setRecipient] = useState("");
  const [message, setMessage] = useState("");
  const validAmount = Number.isInteger(amount) && amount >= GIFT_CARD_MIN && amount <= GIFT_CARD_MAX;
  const bonusOre = validAmount ? giftCardBonusOre(amount * 100, bonus) : 0;

  return (
    <div className="grid items-start gap-8 md:grid-cols-[1fr_1.1fr] lg:gap-12">
      <div className="md:sticky md:top-28">
        <GiftCardVisual brand={brand} codeFormat={codeFormat} amountOre={(validAmount ? amount : 0) * 100} recipientName={recipient} message={message} />
        <p className="mt-3 text-center text-xs text-muted-foreground">Slik ser gavekortet ut. Koden kommer etter betaling.</p>
      </div>

      <form action={action} className="space-y-6 rounded-3xl border bg-card p-6 shadow-sm md:p-8">
        <fieldset>
          <legend className="mb-3 font-medium">Beløp</legend>
          <div className="grid grid-cols-3 gap-2">
            {GIFT_CARD_AMOUNTS.map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => {
                  setAmount(a);
                  setCustom(false);
                }}
                aria-pressed={!custom && amount === a}
                className={cn(
                  "h-12 rounded-xl border text-sm font-medium tabular-nums transition-colors",
                  !custom && amount === a ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-secondary"
                )}
              >
                {formatPrice(a)}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setCustom(true)}
            aria-pressed={custom}
            className={cn("mt-3 text-sm underline-offset-4 hover:underline", custom ? "font-medium" : "text-foreground/70")}
          >
            Annet beløp
          </button>
          {custom && (
            <div className="mt-2">
              <label htmlFor="custom-amount" className="sr-only">Beløp i kroner</label>
              <div className="relative">
                <input
                  id="custom-amount"
                  type="number"
                  inputMode="numeric"
                  min={GIFT_CARD_MIN}
                  max={GIFT_CARD_MAX}
                  step={100}
                  value={Number.isNaN(amount) ? "" : amount}
                  onChange={(e) => setAmount(e.target.valueAsNumber)}
                  className={cn(inputClass, "pr-12")}
                  autoFocus
                />
                <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-foreground/60">kr</span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Fra {formatPrice(GIFT_CARD_MIN)} til {formatPrice(GIFT_CARD_MAX)}.
              </p>
            </div>
          )}
          <input type="hidden" name="amount" value={validAmount ? amount : ""} />
          {bonus && (
            <p
              aria-live="polite"
              className={cn(
                "mt-3 flex items-start gap-2 rounded-xl px-3 py-2.5 text-sm",
                bonusOre > 0 ? "bg-[#F7EEEB] text-[#7A4A42]" : "bg-secondary/60 text-foreground/70"
              )}
            >
              <Gift className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              {bonusOre > 0
                ? `Du får et bonusgavekort på ${formatPrice(bonusOre / 100)} på e-post.`
                : `Kampanje: ${giftCardBonusText(bonus)} du kjøper.`}
            </p>
          )}
        </fieldset>

        <div className="space-y-1.5">
          <label htmlFor="recipient" className="text-sm font-medium">
            Til <span className="font-normal text-foreground/60">(valgfritt)</span>
          </label>
          <input
            id="recipient"
            name="recipient"
            maxLength={60}
            value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
            placeholder="Navnet på den som får gavekortet"
            className={inputClass}
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="message" className="text-sm font-medium">
            Hilsen <span className="font-normal text-foreground/60">(valgfritt)</span>
          </label>
          <textarea
            id="message"
            name="message"
            maxLength={200}
            rows={2}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Gratulerer med dagen!"
            className="w-full rounded-xl border bg-background px-4 py-3 text-[15px] focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="email" className="text-sm font-medium">Din e-post</label>
          <input id="email" name="email" type="email" autoComplete="email" required className={inputClass} />
          <p className="text-xs text-muted-foreground">
            Kvitteringen sendes hit. Gavekortet får du på neste side etter betaling
            {bonus ? ", og bonusgavekortet kommer på e-post." : "."}
          </p>
        </div>

        {state.error && (
          <p role="alert" className="rounded-xl bg-[#F7EEEB] px-4 py-3 text-sm text-[#7A4A42]">
            {state.error}
          </p>
        )}

        <Button type="submit" size="lg" disabled={pending || !validAmount} className="h-12 w-full rounded-full text-base">
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
          {validAmount ? `Kjøp gavekort – ${formatPrice(amount)}` : "Velg beløp"}
        </Button>
      </form>
    </div>
  );
}
