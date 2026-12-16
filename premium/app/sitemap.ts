import type { MetadataRoute } from "next";
import { cities, slug } from "@/lib/data";
import { db, origin, visible } from "@/lib/db";
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const listings = await db.property.findMany({
    where: { ...visible, demo: false },
    select: { slug: true, updated: true },
    take: 49000,
  });
  return [
    ...[
      "",
      "buy",
      "sell",
      "rent",
      "properties",
      "pre-construction",
      "communities",
      "open-houses",
      "luxury",
      "blog",
      "calculator",
      "insights",
      "about",
      "contact",
      "agents",
      "consultation",
      "invest",
      "approval",
      "valuation",
      "landlord",
      "privacy",
      "terms",
      ...Object.keys(cities).map((n) => "communities/" + slug(n)),
    ].map((path) => ({ url: origin + "/" + path })),
    ...listings.map((x) => ({
      url: origin + "/property/" + x.slug,
      lastModified: x.updated,
    })),
  ];
}
