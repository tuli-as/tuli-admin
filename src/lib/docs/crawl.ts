import type { MetadataRoute } from "next";

// Plattformens egen adresse har ingen sider for søkemotorene i den åpne utgaven.

export function appRobots(_host: string): MetadataRoute.Robots {
  return { rules: [{ userAgent: "*", disallow: "/" }] };
}

export function appSitemap(): MetadataRoute.Sitemap {
  return [];
}
