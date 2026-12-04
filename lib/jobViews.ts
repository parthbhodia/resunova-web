import { getSupabaseClient } from "@/lib/supabase";

/**
 * Views of the public job pages (/jobs/<id>/), counted per posting per day in
 * job_page_views (migration 077).
 *
 * Write-only from here: there is deliberately no way to read the counts from
 * the browser. They are internal numbers, read with the service role.
 *
 * Approximate by design: once per browser per job per 24h, obvious bots
 * skipped. It will not match an analytics product's "visitors".
 */

const DEDUPE_PREFIX = "rn_job_viewed_";
const DEDUPE_TTL_MS = 24 * 60 * 60 * 1000;

// Googlebot and friends run JavaScript, so a browser-side counter sees them
// unless it looks. This catches the ones that say who they are.
const BOT_UA = /bot|crawl|spider|slurp|preview|lighthouse|headless|facebookexternalhit|embedly/i;

export function isLikelyBot(nav: Pick<Navigator, "userAgent" | "webdriver"> | undefined): boolean {
  if (!nav) return true;
  if (nav.webdriver) return true;
  return BOT_UA.test(nav.userAgent ?? "");
}

/** True once per browser per job per 24h; false for bots and on the server. */
export function shouldRecordJobView(postingId: string): boolean {
  if (typeof window === "undefined") return false;
  if (isLikelyBot(window.navigator)) return false;
  try {
    const key = DEDUPE_PREFIX + postingId;
    const last = Number(window.localStorage.getItem(key) ?? 0);
    if (Date.now() - last < DEDUPE_TTL_MS) return false;
    window.localStorage.setItem(key, String(Date.now()));
    return true;
  } catch {
    return true; // storage blocked (private mode): count it anyway
  }
}

/** Best effort: a failed count must never reach the reader. */
export async function recordJobView(postingId: string): Promise<void> {
  try {
    const db = getSupabaseClient();
    await db.rpc("record_job_view", { p_posting_id: postingId });
  } catch {
    /* not configured here, function not applied yet, offline: all fine */
  }
}
