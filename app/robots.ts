import { origin } from "@/lib/db";
export const dynamic = "force-dynamic";
export default function robots() {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/login", "/api/", "/unsubscribe", "/dashboard"],
    },
    sitemap: origin + "/sitemap.xml",
  };
}
