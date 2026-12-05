import type { NextConfig } from "next";
import path from "path";
import {
  BLOCKED_CRAWLER_SOURCE,
  blockedCrawlerUserAgentPattern,
} from "./lib/crawlerPolicy";

const nextConfig: NextConfig = {
  // Keep: every indexed URL on this site ends in a slash. Changing it would
  // redirect or 404 the entire existing index.
  trailingSlash: true,
  // Kept as-is through the host move so nothing about rendering changes in the
  // same step as the hosting. Vercel can optimize these; that is a separate,
  // visually-verifiable change.
  images: { unoptimized: true },
  // Crawlers that walk the ~20,000 job pages for their own index or training
  // set get sent to robots.txt instead of a rendered page. A redirect is
  // handled in Vercel's routing layer, so it costs no function call; the list
  // and the reasons live in lib/crawlerPolicy.ts.
  async redirects() {
    return [
      {
        source: BLOCKED_CRAWLER_SOURCE,
        has: [
          {
            type: "header",
            key: "user-agent",
            value: blockedCrawlerUserAgentPattern(),
          },
        ],
        destination: "/robots.txt",
        permanent: false,
      },
    ];
  },
  // Allow mobile/LAN access during dev (e.g. phone or tablet on same Wi-Fi)
  allowedDevOrigins: ["192.168.0.104", "192.168.*"],
  transpilePackages: ["react-pdf", "pdfjs-dist", "@react-pdf/renderer", "docx"],
  turbopack: {
    root: path.resolve(process.cwd()),
  },
  webpack: (config) => {
    config.resolve.fallback = {
      ...config.resolve.fallback,
      canvas: false,
      fs: false,
      path: false,
      stream: false,
      zlib: false,
    };
    return config;
  },
};

export default nextConfig;
