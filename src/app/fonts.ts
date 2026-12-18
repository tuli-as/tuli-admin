import { Alice, Cormorant_Garamond, DM_Sans, Figtree, Fraunces, Gochi_Hand, Instrument_Sans, Instrument_Serif, Libre_Bodoni } from "next/font/google";

// Fonts for the public pages and the admin. Each business's root layout
// (src/app/sites/<id>/layout.tsx) picks its own; the admin uses these.

export const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
  display: "swap",
});

// Fallback heading font; pages use the serif (Cormorant) for headings, so it is not
// preloaded and only downloads if a heading actually uses it
export const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  display: "swap",
  preload: false,
});

// Display serif for large headlines (hero, page titles)
export const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

// More fonts a business can choose (Ryan 2026-11-26: a customer's, for everyone; SiteDesign.font and
// .text). Not preloaded: each downloads only on the sites that use it. Served from our own domain.
export const bodoni = Libre_Bodoni({ variable: "--font-bodoni", subsets: ["latin"], style: ["normal", "italic"], display: "swap", preload: false });
export const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"], display: "swap", preload: false });
/** Handwriting, for the stickers on product pictures */
export const gochi = Gochi_Hand({ variable: "--font-hand", subsets: ["latin"], weight: "400", display: "swap", preload: false });

export const fontVariables = `${dmSans.variable} ${fraunces.variable} ${cormorant.variable} ${bodoni.variable} ${figtree.variable} ${gochi.variable}`;

// Tuli's own look (the admin for every business, and the sign-up at app.tuli.no): Instrument Sans for
// all text, Instrument Serif in italics for a word that should stand out, Alice for the «tuli.» name.
// The same fonts as tuli.no. Set up in `.tuli` in globals.css.
export const instrumentSans = Instrument_Sans({
  variable: "--font-instrument-sans",
  subsets: ["latin"],
  display: "swap",
});

export const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  display: "swap",
  preload: false,
});

export const alice = Alice({
  variable: "--font-alice",
  subsets: ["latin"],
  weight: "400",
  display: "swap",
  preload: false,
});

export const tuliFontVariables = `${instrumentSans.variable} ${instrumentSerif.variable} ${alice.variable}`;
