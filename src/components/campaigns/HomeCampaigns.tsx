import Image from "next/image";
import Link from "next/link";
import { Gift, Sparkles } from "lucide-react";
import { formatCampaignDate, type HomeCampaignCard } from "@/plugins/campaigns/api/campaigns";
import { categoryTheme } from "@/lib/treatment-theme";
import { cn, formatPrice } from "@/lib/utils";

/** Same look as the product cards in the shop, so offers feel familiar */
export function CampaignCard({ card, priority }: { card: HomeCampaignCard; priority: boolean }) {
  const theme = categoryTheme(card.treatmentGroup);
  const Icon = card.treatmentGroup ? theme.icon : card.kind === "giftcard" ? Gift : Sparkles;

  return (
    <Link
      href={card.href}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className={cn("relative aspect-square overflow-hidden", card.image ? "bg-white" : theme.tint)}>
        {card.image ? (
          <Image
            src={card.image}
            alt={card.title}
            fill
            priority={priority}
            sizes="(min-width: 640px) 17rem, 72vw"
            className="object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          />
        ) : (
          // Without a picture: the treatment category's colour and icon, or a gift
          <div className="flex h-full items-center justify-center">
            <span className={cn("flex h-20 w-20 items-center justify-center rounded-full", theme.soft, theme.text)}>
              <Icon className="h-9 w-9" aria-hidden />
            </span>
          </div>
        )}
        {card.badge && (
          <span className="absolute left-3 top-3 rounded-full bg-[#7A4A42] px-2.5 py-1 text-xs font-semibold text-white">
            {card.badge}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <p className="mb-1 text-[11px] uppercase tracking-[0.14em] text-muted-foreground">{card.eyebrow}</p>
        <h3 className="text-sm font-medium leading-snug md:text-[15px]">{card.title}</h3>
        <div className="mt-auto flex flex-wrap items-baseline gap-x-2 pt-3">
          {card.price != null && (
            <span className="font-semibold tabular-nums">
              {card.pricePrefix && <span className="font-normal text-muted-foreground">{card.pricePrefix} </span>}
              {formatPrice(card.price)}
            </span>
          )}
          {card.price != null && card.before != null && card.before > card.price && (
            <span className="text-sm text-muted-foreground line-through tabular-nums">{formatPrice(card.before)}</span>
          )}
          {card.endsOn && <span className="w-full pt-1 text-xs text-muted-foreground">Til {formatCampaignDate(card.endsOn)}</span>}
        </div>
      </div>
    </Link>
  );
}
