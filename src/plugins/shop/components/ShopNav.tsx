import Link from "next/link";
import { cn } from "@/lib/utils";
import { categoriesInGroup, shopGroups, type ShopGroup } from "../shared/filter";

interface ShopNavProps {
  categories: { slug: string; name: string; parentCategory: string }[];
  /** Group shown as active (and whose sub-categories are listed) */
  activeGroup?: ShopGroup;
  activeCategory?: string;
  /** On /produkter: switch group in place instead of loading a new page */
  onGroupChange?: (group: string | null) => void;
}

/** Two-level shop navigation: Alle / Ansikt / Kropp / the single-category tabs, then the sub-categories. */
export default function ShopNav({ categories, activeGroup, activeCategory, onGroupChange }: ShopNavProps) {
  const subcategories = activeGroup ? categoriesInGroup(categories, activeGroup) : [];
  const pill = (active: boolean) =>
    cn(
      "inline-block whitespace-nowrap rounded-full border px-4 py-2 text-sm transition-colors",
      active ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-secondary"
    );

  // Nothing to choose between without groups
  if (!shopGroups(categories).length) return null;
  return (
    <nav aria-label="Produktkategorier" className="space-y-3">
      <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <li className="shrink-0">
          {onGroupChange ? (
            <button type="button" onClick={() => onGroupChange(null)} aria-pressed={!activeGroup} className={pill(!activeGroup)}>
              Alle produkter
            </button>
          ) : (
            <Link href="/produkter" className={pill(!activeGroup)}>
              Alle produkter
            </Link>
          )}
        </li>
        {shopGroups(categories).map((group) => (
          <li key={group.slug} className="shrink-0">
            {onGroupChange ? (
              <button
                type="button"
                onClick={() => onGroupChange(group.slug)}
                aria-pressed={activeGroup?.slug === group.slug}
                className={pill(activeGroup?.slug === group.slug)}
              >
                {group.name}
              </button>
            ) : (
              <Link href={`/produkter?gruppe=${group.slug}`} className={pill(activeGroup?.slug === group.slug)}>
                {group.name}
              </Link>
            )}
          </li>
        ))}
      </ul>

      {subcategories.length > 1 && (
        <ul className="-mx-4 flex gap-x-5 gap-y-2 overflow-x-auto px-4 text-sm [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {subcategories.map((category) => (
            <li key={category.slug} className="shrink-0">
              <Link
                href={`/kategorier/${category.slug}`}
                className={cn(
                  "inline-block border-b-2 py-1 transition-colors",
                  category.slug === activeCategory
                    ? "border-primary font-medium text-foreground"
                    : "border-transparent text-foreground/65 hover:text-foreground"
                )}
              >
                {category.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </nav>
  );
}
