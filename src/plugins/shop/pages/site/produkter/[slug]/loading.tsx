// Placeholder while a product page loads
export default function ProductLoading() {
  return (
    <div className="container mx-auto px-4 py-8 md:py-12" aria-busy="true" aria-label="Laster produktet">
      <div className="grid gap-8 md:grid-cols-2 md:gap-12">
        <div className="aspect-square rounded-2xl bg-muted animate-pulse" />
        <div className="space-y-4 md:pt-6">
          <div className="h-3 w-24 rounded bg-muted animate-pulse" />
          <div className="h-10 w-3/4 rounded-lg bg-muted animate-pulse" />
          <div className="h-8 w-28 rounded bg-muted animate-pulse" />
          <div className="h-4 w-full rounded bg-muted animate-pulse" />
          <div className="h-4 w-5/6 rounded bg-muted animate-pulse" />
          <div className="mt-6 h-12 w-full rounded-full bg-muted animate-pulse" />
        </div>
      </div>
    </div>
  );
}
