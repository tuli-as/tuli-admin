/**
 * The handwritten sticker over the corner of a product picture (Ryan 2026-11-26: a customer's, for
 * every business whose shop shows colours): in the product's dark colour, with its own colour as text.
 * `.klistremerke` in globals.css.
 */
export default function Sticker({ lines, color, ink, className }: { lines: string[]; color: string; ink: string; className?: string }) {
  if (!lines.length) return null;
  return (
    <div className={`klistremerke ${className ?? ""}`} aria-hidden="true" style={{ "--k-bg": ink, "--k-ink": color } as React.CSSProperties}>
      {lines.map((line) => (
        <span key={line}>{line}</span>
      ))}
    </div>
  );
}
