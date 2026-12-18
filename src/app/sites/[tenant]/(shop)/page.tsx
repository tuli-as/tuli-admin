import type { Metadata } from "next";
import HomeStandard from "@/components/sites/standard/StandardHome";
import { visitorPage } from "@/lib/tenant/visitors";

// The home page, from the standard template

// Campaigns change from the admin; rebuild the page at most every 5 minutes
export const revalidate = 300;

export const metadata: Metadata = { alternates: { canonical: "/" } };

function HomePage() {
  return <HomeStandard />;
}

export default visitorPage(HomePage);
