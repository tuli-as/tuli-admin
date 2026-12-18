/** A ring with how far something has come, in the light green of the progress bars (Ryan 2026-11-28) */
export default function ProgressRing({
  done,
  of,
  label,
  id,
  size = 56,
}: {
  done: number;
  of: number;
  /** What it counts, for screen readers */
  label: string;
  /** Unique on the page: the gradient is looked up by it */
  id: string;
  size?: number;
}) {
  const r = 22;
  const length = 2 * Math.PI * r;
  const share = of ? done / of : 0;
  return (
    <div
      className="relative grid shrink-0 place-items-center"
      style={{ width: size, height: size }}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={of}
      aria-valuenow={done}
      aria-valuetext={`${done} av ${of}`}
    >
      <svg viewBox="0 0 56 56" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="28" cy="28" r={r} fill="none" strokeWidth="5" className="stroke-foreground/[0.07]" />
        <circle
          cx="28"
          cy="28"
          r={r}
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
          stroke={`url(#${id})`}
          strokeDasharray={length}
          strokeDashoffset={length * (1 - share)}
          className="transition-[stroke-dashoffset] duration-700 motion-reduce:transition-none"
        />
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#6fcb98" />
            <stop offset="100%" stopColor="#44a774" />
          </linearGradient>
        </defs>
      </svg>
      <span className="stat-number text-sm">
        {done}/{of}
      </span>
    </div>
  );
}
