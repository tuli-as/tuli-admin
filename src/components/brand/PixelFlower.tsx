// Tuli's pixel flower (the logo on tuli.no, BlomstMark in tuli-web's src/components/site/TulipMark.tsx):
// a daisy of 17 × 17 squares, white petals round a yellow middle. Shown here without the animation, and
// best in a multiple of 17 px (17, 34) so every square is whole pixels. Used by «Drevet av tuli.» in the
// admin and «Nettside laget av Tuli.no» on the websites (Ryan 2026-11-28).

const FLOWER = [
  ".......PPP.......",
  "......PPPPP......",
  "......PPPPP......",
  "..PPP.PPPPP.PPP..",
  ".PPPPP.PPP.PPPPP.",
  ".PPPPP.PPP.PPPPP.",
  ".PPPPPPCCCPPPPPP.",
  "..PPPPCCCCCPPPP..",
  "......CCCCC......",
  "..PPPPCCCCCPPPP..",
  ".PPPPPPCCCPPPPPP.",
  ".PPPPP.PPP.PPPPP.",
  ".PPPPP.PPP.PPPPP.",
  "..PPP.PPPPP.PPP..",
  "......PPPPP......",
  "......PPPPP......",
  ".......PPP.......",
];

const SQUARES = FLOWER.flatMap((row, y) => [...row].flatMap((ch, x) => (ch === "." ? [] : [{ x, y, middle: ch === "C" }])));

export default function PixelFlower({ size = 17, petal = "#FFFFFF", middle = "#FEB305", className = "" }: { size?: number; petal?: string; middle?: string; className?: string }) {
  return (
    <svg viewBox="0 0 17 17" width={size} height={size} shapeRendering="crispEdges" aria-hidden="true" className={`shrink-0 ${className}`}>
      {SQUARES.map((s) => (
        <rect key={`${s.x}-${s.y}`} x={s.x} y={s.y} width={1} height={1} fill={s.middle ? middle : petal} />
      ))}
    </svg>
  );
}
