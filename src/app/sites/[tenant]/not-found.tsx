import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { siteConstants } from "@/lib/tenant/site-constants";
import { getSite, getTenant } from "@/lib/tenant/context";
import { closedToVisitor } from "@/lib/tenant/visitors";

export default async function NotFound() {
  const [{ BRAND_NAME, LOGO, BOOKING_URL, FREE_SHIPPING_THRESHOLD }, { modules }, settings] = await Promise.all([siteConstants(), getTenant(), getSite()]);
  // Next sends this page along with every other one. While the website is closed the visitor must not get the menu
  // and the footer that way; the layout shows «Kommer snart»
  if (await closedToVisitor()) return null;
  return (
    <>
    <Header site={{ BRAND_NAME, LOGO, BOOKING_URL, FREE_SHIPPING_THRESHOLD, modules, nav: settings.nav }} />
    <main className="flex-1 container mx-auto px-4 py-24 text-center">
      <h1 className="text-6xl font-bold mb-4">404</h1>
      <h2 className="text-2xl font-semibold mb-2">Siden ble ikke funnet</h2>
      <p className="text-muted-foreground mb-8">
        Beklager, vi kunne ikke finne siden du leter etter.
      </p>
      <Button asChild>
        <Link href="/">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Tilbake til forsiden
        </Link>
      </Button>
    </main>
    <Footer />
    </>
  );
}
