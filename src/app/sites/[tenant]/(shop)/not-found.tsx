import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

// Not found inside the shop: the shop layout already has the header and footer
// (the root not-found.tsx adds its own, for addresses outside every layout).
export default function NotFound() {
  return (
    <main className="container mx-auto flex-1 px-4 py-24 text-center">
      <h1 className="mb-4 text-6xl font-bold">404</h1>
      <h2 className="mb-2 text-2xl font-semibold">Siden ble ikke funnet</h2>
      <p className="mb-8 text-muted-foreground">Beklager, vi kunne ikke finne siden du leter etter.</p>
      <Button asChild>
        <Link href="/">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Tilbake til forsiden
        </Link>
      </Button>
    </main>
  );
}
