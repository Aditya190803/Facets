import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/brand";

export default function robots(): MetadataRoute.Robots {
  return {
    // /result pages are noindex, which crawlers can only see if they may fetch them.
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/history", "/settings"] },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
