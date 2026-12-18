import { formatPrice } from "@/lib/utils";

const kr = (ore: number) => formatPrice(Math.round(ore / 100));
const dayLabel = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short", timeZone: "UTC" });
const label = (date: string) => dayLabel.format(new Date(`${date}T12:00:00Z`));

/**
 * The sales per day as thin bars (Ryan 2026-11-29, Salg): one series, so no legend; the title says what it
 * is. Each bar shows its day and amount on hover, and the same numbers are in a table for screen
 * readers. Rounded only at the top, anchored to the baseline, with a gap between the bars.
 */
export default function SalesBars({ days, title }: { days: { date: string; ore: number }[]; title: string }) {
  const max = Math.max(1, ...days.map((d) => d.ore));
  return (
    <figure className="mt-4">
      <div className="flex h-24 items-end gap-[2px] border-b border-foreground/10" aria-hidden>
        {days.map((d) => (
          <span key={d.date} className="group relative flex h-full min-w-0 flex-1 items-end">
            <span
              className="w-full rounded-t-[4px] bg-[#5a8f6c] transition-colors group-hover:bg-[#2f6b48]"
              style={{ height: d.ore ? `${Math.max(4, (d.ore / max) * 100)}%` : "2px", opacity: d.ore ? 1 : 0.35 }}
            />
            <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1.5 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-[#1E1B17] px-2 py-1 text-[11px] text-white shadow-lg group-hover:block">
              {label(d.date)}: {kr(d.ore)}
            </span>
          </span>
        ))}
      </div>
      <figcaption className="mt-1.5 flex justify-between text-[11px] text-muted-foreground">
        <span>{days[0] ? label(days[0].date) : ""}</span>
        <span>I dag</span>
      </figcaption>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">Dag</th>
            <th scope="col">Salg</th>
          </tr>
        </thead>
        <tbody>
          {days.map((d) => (
            <tr key={d.date}>
              <td>{label(d.date)}</td>
              <td>{kr(d.ore)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
