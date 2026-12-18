import {
  Droplets,
  Eye,
  Flower2,
  Hand,
  Heart,
  Leaf,
  PersonStanding,
  Sparkles,
  Sun,
  Syringe,
  Zap,
  type LucideIcon,
} from "lucide-react";

// One muted colour and an icon per treatment category, used on /behandlinger, the treatment
// pages and campaign cards. Chosen per category in Admin → Behandlinger. Full class strings
// so Tailwind picks them up.
export interface CategoryTheme {
  icon: LucideIcon;
  /** Light background for bands and cards */
  tint: string;
  /** Stronger chip / icon background */
  soft: string;
  /** Accent text colour */
  text: string;
  /** Small dot / indicator */
  dot: string;
  /** Border in the category colour */
  border: string;
}

type Palette = Omit<CategoryTheme, "icon"> & { label: string; swatch: string };

export const CATEGORY_COLORS: Record<string, Palette> = {
  rose: { label: "Rosé", swatch: "#B97F73", tint: "bg-[#F7EEEB]", soft: "bg-[#EBD5D0]", text: "text-[#7A4A42]", dot: "bg-[#B97F73]", border: "border-[#E3C7C0]" },
  sage: { label: "Salvie", swatch: "#7E9574", tint: "bg-[#EFF3EC]", soft: "bg-[#D8E2D1]", text: "text-[#4C5F44]", dot: "bg-[#7E9574]", border: "border-[#C9D6C0]" },
  sand: { label: "Sand", swatch: "#B08C5E", tint: "bg-[#F6F0E6]", soft: "bg-[#EADBC8]", text: "text-[#6B5235]", dot: "bg-[#B08C5E]", border: "border-[#E0CDB3]" },
  sky: { label: "Dueblå", swatch: "#7590AA", tint: "bg-[#EDF1F5]", soft: "bg-[#D5DEE7]", text: "text-[#44596D]", dot: "bg-[#7590AA]", border: "border-[#C5D2DE]" },
  lilac: { label: "Lyng", swatch: "#94809F", tint: "bg-[#F2EEF5]", soft: "bg-[#E1D9EA]", text: "text-[#5B4C6B]", dot: "bg-[#94809F]", border: "border-[#D6CBE1]" },
  plum: { label: "Plomme", swatch: "#9A6B7E", tint: "bg-[#F5EDF0]", soft: "bg-[#E8D3DC]", text: "text-[#6E4255]", dot: "bg-[#9A6B7E]", border: "border-[#DFC3CF]" },
  terracotta: { label: "Terrakotta", swatch: "#B9785A", tint: "bg-[#F8EFEA]", soft: "bg-[#EFD7CB]", text: "text-[#7D4A33]", dot: "bg-[#B9785A]", border: "border-[#E6C6B6]" },
  olive: { label: "Oliven", swatch: "#8C8A5C", tint: "bg-[#F3F2EA]", soft: "bg-[#E2E0CC]", text: "text-[#5A5833]", dot: "bg-[#8C8A5C]", border: "border-[#D6D3B8]" },
  sea: { label: "Havgrønn", swatch: "#6E9590", tint: "bg-[#ECF3F2]", soft: "bg-[#D3E3E1]", text: "text-[#41615D]", dot: "bg-[#6E9590]", border: "border-[#C1D7D4]" },
  slate: { label: "Skifer", swatch: "#7C7F86", tint: "bg-[#F0F1F2]", soft: "bg-[#DDDFE2]", text: "text-[#4A4D53]", dot: "bg-[#7C7F86]", border: "border-[#CDD0D4]" },
};

export const CATEGORY_ICONS: Record<string, { label: string; icon: LucideIcon }> = {
  syringe: { label: "Sprøyte", icon: Syringe },
  droplets: { label: "Dråper", icon: Droplets },
  person: { label: "Kropp", icon: PersonStanding },
  zap: { label: "Laser", icon: Zap },
  eye: { label: "Øye", icon: Eye },
  sparkles: { label: "Glans", icon: Sparkles },
  sun: { label: "Sol", icon: Sun },
  leaf: { label: "Blad", icon: Leaf },
  flower: { label: "Blomst", icon: Flower2 },
  heart: { label: "Hjerte", icon: Heart },
  hand: { label: "Hånd", icon: Hand },
};

/** Colours and icons the original categories had before they could be chosen */
const DEFAULTS: Record<string, { color: string; icon: string }> = {
  injeksjoner: { color: "rose", icon: "syringe" },
  biostimulerende: { color: "sage", icon: "droplets" },
  hudbehandlinger: { color: "sand", icon: "person" },
  laser: { color: "sky", icon: "zap" },
  "vipper-og-bryn": { color: "lilac", icon: "eye" },
};

export function categoryTheme(category: { slug: string; color?: string; icon?: string } | null | undefined): CategoryTheme {
  const fallback = (category && DEFAULTS[category.slug]) || { color: "sand", icon: "sparkles" };
  const palette = CATEGORY_COLORS[category?.color || ""] ?? CATEGORY_COLORS[fallback.color];
  const icon = CATEGORY_ICONS[category?.icon || ""] ?? CATEGORY_ICONS[fallback.icon];
  const { tint, soft, text, dot, border } = palette;
  return { tint, soft, text, dot, border, icon: icon.icon };
}

/** The colour and icon a category shows (its own choice, or the original default) */
export function categoryLook(category: { slug: string; color?: string; icon?: string }): { color: string; icon: string } {
  const fallback = DEFAULTS[category.slug] ?? { color: "sand", icon: "sparkles" };
  return {
    color: category.color && CATEGORY_COLORS[category.color] ? category.color : fallback.color,
    icon: category.icon && CATEGORY_ICONS[category.icon] ? category.icon : fallback.icon,
  };
}
