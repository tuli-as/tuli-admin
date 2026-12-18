// Placeholder while a shop page loads (shown at once when a link is clicked)
export default function ShopSkeleton() {
  return (
    <div className="container mx-auto px-4 py-10 md:py-14" aria-busy="true" aria-label="Laster produkter">
      <div className="h-3 w-28 rounded bg-muted animate-pulse" />
      <div className="mt-4 h-12 w-56 rounded-lg bg-muted animate-pulse md:h-16" />
      <div className="mt-8 flex flex-wrap gap-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-9 w-24 rounded-full bg-muted animate-pulse" />
        ))}
      </div>
      <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 md:gap-6 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm">
            <div className="aspect-square bg-muted animate-pulse" />
            <div className="space-y-2 p-4">
              <div className="h-3 w-1/3 rounded bg-muted animate-pulse" />
              <div className="h-4 w-full rounded bg-muted animate-pulse" />
              <div className="h-4 w-1/4 rounded bg-muted animate-pulse" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
