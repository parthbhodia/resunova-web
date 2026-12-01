/**
 * Crawlers we turn away from the job pages, and the ones we must never turn away.
 *
 * The job pages (`/jobs/`, `/jobs/<id>/`, about 20,000 URLs) exist to be found in
 * search. Every render costs a Vercel function call and API requests, and the
 * crawlers that walk all of them for their own purposes (SEO tool indexes, AI
 * training sets) send nobody back. Search engines, and AI search that cites and
 * links its sources, do send people back, so they stay allowed. PerplexityBot
 * is the exception: blocked for its volume, on the founder's word.
 *
 * Two layers read this one list:
 *   - `app/robots.ts` asks these crawlers to stay off `/jobs/` (honest ones obey).
 *   - `next.config.ts` redirects a job-page request whose user agent names one of
 *     them to `/robots.txt`. That rule runs in Vercel's routing layer, before any
 *     function, so it adds no cost per request and stops a crawler that ignores
 *     robots.txt but still says who it is.
 *
 * A crawler that lies about its user agent gets through both. Verifying a bot by
 * where its requests come from is the Vercel Firewall's job (Bot Protection),
 * which is set in the dashboard, not here.
 *
 * Every name is matched as written, case included, anywhere in the user agent.
 * Check a new name against `NEVER_BLOCK` (the test does): "GPTBot" must not
 * match "ChatGPT-User", and "ClaudeBot" must not match "Claude-SearchBot".
 */

/** Crawlers that build their own index or training set from our pages. */
export const BLOCKED_CRAWLERS = [
  // SEO and backlink tools
  "AhrefsBot",
  "AhrefsSiteAudit",
  "SemrushBot",
  "SiteAuditBot",
  "MJ12bot",
  "DotBot",
  "rogerbot",
  "DataForSeoBot",
  "BLEXBot",
  "SerpstatBot",
  "Barkrowler",
  "MegaIndex",
  // AI training and dataset crawlers
  "GPTBot",
  "CCBot",
  "ClaudeBot",
  "anthropic-ai",
  "Bytespider",
  "Amazonbot",
  "meta-externalagent",
  "cohere-ai",
  "Diffbot",
  "ImagesiftBot",
  "Omgilibot",
  "Timpibot",
  "AI2Bot",
  // Perplexity's answer-engine index. Blocked on the founder's word on
  // 2026-12-01: 16k requests a day for very few visitors. Perplexity-User (a
  // person asking about this page) stays allowed.
  "PerplexityBot",
  // Parallel Web Systems' index for the web-search API it sells to AI agents.
  // 4,200 requests in one 15-minute window on 2026-12-01 (Vercel Firewall).
  "ShapBot",
] as const;

/**
 * User agents that must keep reaching the job pages: search engines, AI search
 * and assistants that link to their sources, and link previews. A test checks
 * that no blocked name matches any of these.
 */
export const NEVER_BLOCK = [
  "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)",
  "DuckDuckBot/1.1; (+http://duckduckgo.com/duckduckbot.html)",
  "Mozilla/5.0 (compatible; YandexBot/3.0; +http://yandex.com/bots)",
  "Mozilla/5.0 (compatible; Applebot/0.1; +http://www.apple.com/go/applebot)",
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot",
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot",
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Perplexity-User/1.0; +https://perplexity.ai/perplexity-user)",
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Claude-SearchBot/1.0; +Claude-SearchBot@anthropic.com)",
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Claude-User/1.0; +Claude-User@anthropic.com)",
  "DuckAssistBot/1.2; (+http://duckduckgo.com/duckassistbot.html)",
  // Parallel's user-initiated fetcher (a person's agent asked for this page).
  // Written in the form Parallel publishes for ShapBot; the exact string is not
  // confirmed. What matters is that "ShapBot" never matches it.
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; Shap-User/0.1.0",
  "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
  "meta-externalfetcher/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)",
  "LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)",
  "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)",
  "Twitterbot/1.0",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
] as const;

/** The paths turned away. `:path*` also matches `/jobs` itself. */
export const BLOCKED_CRAWLER_SOURCE = "/jobs/:path*";

/** Escape a name for use inside a regular expression. */
function escapeForRegex(name: string): string {
  return name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * The user-agent pattern for a Next `has` condition. Next compares it against
 * the whole header (it wraps the value in `^...$`), so it is padded with `.*`.
 */
export function blockedCrawlerUserAgentPattern(): string {
  return `.*(${BLOCKED_CRAWLERS.map(escapeForRegex).join("|")}).*`;
}

/** True when this user agent would be turned away from the job pages. */
export function isBlockedCrawler(userAgent: string): boolean {
  return new RegExp(`^${blockedCrawlerUserAgentPattern()}$`).test(userAgent);
}
