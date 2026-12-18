import { plainText } from "@/lib/tenant/rich-text";
import type { Metadata } from "next";
import AboutStandard from "@/components/sites/standard/StandardAbout";
import { getSite } from "@/lib/tenant/context";
import { siteConstants } from "@/lib/tenant/site-constants";
import { visitorMetadata, visitorPage } from "@/lib/tenant/visitors";

// «Om oss», from the standard template

async function pageMetadata(): Promise<Metadata> {
  const site = await getSite();
  const { BRAND_NAME } = await siteConstants();
  // The owner's own page at /om-oss (Mine sider) has its own description (Ryan 2026-12-13)
  const own = site.content?.pages?.find((p) => p.slug === "om-oss")?.description;
  return { title: "Om oss", description: own || plainText(site.content?.about?.text).slice(0, 160) || site.brand?.tagline || `Om ${BRAND_NAME}.`, alternates: { canonical: "/om-oss" } };
}

function AboutPage() {
  return <AboutStandard />;
}

export default visitorPage(AboutPage);
export const generateMetadata = visitorMetadata(pageMetadata);
