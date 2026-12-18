import { siApplepay, siGooglepay, siKlarna, siVisa, type SimpleIcon } from "simple-icons";

// The payment methods in the checkout, as small cards with each brand's own logo and colours
// (logos from Simple Icons, CC0; Mastercard drawn here, since its two colours are the logo).

const METHODS: { icon: SimpleIcon | "mastercard" | "vipps"; label: string; background: string; color: string }[] = [
  { icon: "vipps", label: "Vipps", background: "#FF5B24", color: "#FFFFFF" },
  { icon: siVisa, label: "Visa", background: "#FFFFFF", color: `#${siVisa.hex}` },
  { icon: "mastercard", label: "Mastercard", background: "#FFFFFF", color: "" },
  { icon: siApplepay, label: "Apple Pay", background: "#FFFFFF", color: "#000000" },
  { icon: siGooglepay, label: "Google Pay", background: "#FFFFFF", color: "#3C4043" },
  { icon: siKlarna, label: "Klarna", background: `#${siKlarna.hex}`, color: "#0B051D" },
];

function Mastercard() {
  return (
    <svg role="img" aria-label="Mastercard" viewBox="0 0 32 20" className="h-[18px] w-auto">
      <circle cx="11" cy="10" r="8" fill="#EB001B" />
      <circle cx="21" cy="10" r="8" fill="#F79E1B" />
      <path d="M16 3.75a8 8 0 0 1 0 12.5 8 8 0 0 1 0-12.5Z" fill="#FF5F00" />
    </svg>
  );
}

/** `vipps`: show Vipps only when it is switched on in the checkout */
export default function PaymentLogos({ className, vipps = false }: { className?: string; vipps?: boolean }) {
  return (
    <ul className={className ?? "flex flex-wrap items-center gap-2"} aria-label="Betalingsmåter">
      {METHODS.filter((m) => vipps || m.icon !== "vipps").map(({ icon, label, background, color }) => (
        <li key={label} title={label} className="flex h-7 w-11 items-center justify-center rounded-md shadow-sm" style={{ background }}>
          {icon === "mastercard" ? (
            <Mastercard />
          ) : icon === "vipps" ? (
            <span className="text-[13px] font-bold lowercase tracking-tight" style={{ color }}>
              vipps
            </span>
          ) : (
            <svg role="img" aria-label={label} viewBox="0 0 24 24" className="h-7 w-7" fill={color}>
              <path d={icon.path} />
            </svg>
          )}
        </li>
      ))}
    </ul>
  );
}
