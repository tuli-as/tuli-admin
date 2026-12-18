import type { PriceGroup } from "@/lib/treatment-types";
import { formatPrice } from "@/lib/utils";

/** Price menu: label, dotted leader, price. */
export default function PriceList({ groups }: { groups: PriceGroup[] }) {
  return (
    <div className="space-y-5">
      {groups.map((group, i) => (
        <div key={group.title ?? i}>
          {group.title && (
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground mb-2">
              {group.title}
            </p>
          )}
          <ul className="space-y-2">
            {group.items.map((item) => (
              <li key={item.label} className="flex items-baseline gap-2 text-[15px]">
                <span className="text-foreground/85">{item.label}</span>
                <span
                  className="min-w-6 flex-1 translate-y-[-3px] border-b border-dotted border-foreground/25"
                  aria-hidden
                />
                <span className="shrink-0 tabular-nums">
                  {item.from && <span className="text-muted-foreground">fra </span>}
                  <span className="font-medium">{formatPrice(item.price)}</span>
                  {item.suffix && <span className="text-muted-foreground"> {item.suffix}</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
