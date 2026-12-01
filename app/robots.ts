import type { MetadataRoute } from "next";
import { BLOCKED_CRAWLERS } from "@/lib/crawlerPolicy";

const SITE_URL = "https://www.resunova.io";

export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/"],
      },
      // A crawler named in its own group ignores the "*" group, so this one
      // repeats /api/ as well as asking to stay off the job pages.
      {
        userAgent: [...BLOCKED_CRAWLERS],
        allow: "/",
        disallow: ["/api/", "/jobs/"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
