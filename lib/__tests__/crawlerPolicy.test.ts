/**
 * Turning crawlers away from the job pages must never turn away a search engine,
 * an AI search that links its sources, a link preview, or a person. These tests
 * hold both halves, and check the rule through Next's own header matcher, which
 * is what decides at request time.
 */
import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";

import robots from "@/app/robots";
import nextConfig from "@/next.config";
import {
  BLOCKED_CRAWLERS,
  BLOCKED_CRAWLER_SOURCE,
  NEVER_BLOCK,
  blockedCrawlerUserAgentPattern,
  isBlockedCrawler,
} from "@/lib/crawlerPolicy";

const require_ = createRequire(import.meta.url);
const { matchHas } = require_(
  "next/dist/shared/lib/router/utils/prepare-destination",
) as {
  matchHas: (
    req: { headers: Record<string, string> },
    query: Record<string, string>,
    has: unknown[],
  ) => false | Record<string, string>;
};

/** User agents as the crawlers publish them. */
const REAL_BLOCKED = [
  "Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)",
  "Mozilla/5.0 (compatible; SemrushBot/7~bl; +http://www.semrush.com/bot.html)",
  "Mozilla/5.0 (compatible; MJ12bot/v1.4.8; http://mj12bot.com/)",
  "Mozilla/5.0 (compatible; DotBot/1.2; +https://opensiteexplorer.org/dotbot; help@moz.com)",
  "Mozilla/5.0 (compatible; DataForSeoBot/1.0; +https://dataforseo.com/dataforseo-bot)",
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)",
  "CCBot/2.0 (https://commoncrawl.org/faq/)",
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)",
  "Mozilla/5.0 (Linux; Android 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36 (compatible; Bytespider; spider-feedback@bytedance.com)",
  "Mozilla/5.0 (compatible; Amazonbot/0.1; +https://developer.amazon.com/support/amazonbot)",
  "meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)",
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ShapBot/0.1.0",
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)",
];

type Redirect = {
  source: string;
  destination: string;
  permanent: boolean;
  has?: { type: string; key: string; value: string }[];
};

async function crawlerRedirect(): Promise<Redirect> {
  const redirects = (await nextConfig.redirects?.()) as Redirect[] | undefined;
  const rule = (redirects ?? []).find((r) => r.source === BLOCKED_CRAWLER_SOURCE);
  if (!rule) throw new Error("no redirect for the job pages");
  return rule;
}

describe("which crawlers are turned away", () => {
  it.each(REAL_BLOCKED)("turns away %s", (ua) => {
    expect(isBlockedCrawler(ua)).toBe(true);
  });

  it.each(NEVER_BLOCK)("never turns away %s", (ua) => {
    expect(isBlockedCrawler(ua)).toBe(false);
  });

  it("matches every listed name inside an ordinary user agent", () => {
    for (const name of BLOCKED_CRAWLERS) {
      expect(isBlockedCrawler(`Mozilla/5.0 (compatible; ${name}/1.0)`), name).toBe(true);
    }
  });

  it("does not turn away an empty or missing user agent", () => {
    expect(isBlockedCrawler("")).toBe(false);
  });
});

describe("the redirect Next applies to job pages", () => {
  it("covers /jobs/ and every posting, and sends the crawler to robots.txt without a cached redirect", async () => {
    const rule = await crawlerRedirect();
    expect(rule.source).toBe("/jobs/:path*");
    expect(rule.destination).toBe("/robots.txt");
    // A permanent redirect is cached by clients; a temporary one lets the list change.
    expect(rule.permanent).toBe(false);
  });

  it("matches on the user agent with the shared pattern", async () => {
    const rule = await crawlerRedirect();
    expect(rule.has).toEqual([
      { type: "header", key: "user-agent", value: blockedCrawlerUserAgentPattern() },
    ]);
  });

  it("Next's own header matcher turns away a listed crawler and lets everyone else through", async () => {
    const { has } = await crawlerRedirect();
    const hit = (ua: string) => matchHas({ headers: { "user-agent": ua } }, {}, has ?? []);
    for (const ua of REAL_BLOCKED) expect(hit(ua), ua).not.toBe(false);
    for (const ua of NEVER_BLOCK) expect(hit(ua), ua).toBe(false);
    expect(matchHas({ headers: {} }, {}, has ?? [])).toBe(false);
  });
});

describe("robots.txt", () => {
  const rules = () => {
    const r = robots().rules;
    return Array.isArray(r) ? r : [r];
  };

  it("still lets every other crawler, Googlebot included, read the job pages", () => {
    const star = rules().find((r) => r.userAgent === "*");
    expect(star).toBeDefined();
    expect(star?.disallow).toEqual(["/api/"]);
  });

  it("asks every listed crawler to stay off /jobs/ and keeps /api/ closed to it", () => {
    const named = rules().find((r) => Array.isArray(r.userAgent));
    expect(named?.userAgent).toEqual([...BLOCKED_CRAWLERS]);
    expect(named?.disallow).toEqual(["/api/", "/jobs/"]);
  });

  it("names no crawler that must stay allowed", () => {
    for (const r of rules()) {
      const agents = Array.isArray(r.userAgent) ? r.userAgent : [r.userAgent];
      for (const agent of agents) {
        if (agent === "*" || agent === undefined) continue;
        for (const ua of NEVER_BLOCK) expect(ua.includes(agent), `${agent} in ${ua}`).toBe(false);
      }
    }
  });
});
