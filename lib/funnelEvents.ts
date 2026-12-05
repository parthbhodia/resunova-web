/**
 * A copy of a few GA4 events in our own `client_events` table, for accounts
 * in their first two weeks.
 *
 * WHY: GA4 cannot tell us what one account did. On 2026-12-05, 8 of the
 * 14 accounts created in the previous two weeks never scanned. Each signed in
 * once and left, and `client_events` held nothing for any of them, because
 * its first event (`report_view`) needs a finished scan. We could not tell
 * "came for the jobs and left" from "tried to upload and it failed". These
 * rows answer that per account: which screens a new account opened, whether
 * it started a scan, and why a scan was refused or failed.
 *
 * WHAT IS COPIED, AND WHEN:
 * - only the events in `MIRRORED_EVENTS`: account, screen and scan events,
 *   never a click on a job or a blog prompt;
 * - only for a signed-in account created less than `FUNNEL_WINDOW_DAYS`
 *   ago, so the table grows with sign-ups, not with use;
 * - each screen (`app_view` + its view) once per browser tab, so moving
 *   between screens does not write a row every time.
 *
 * It runs whether or not GA is loaded: an ad blocker hides a visitor from GA,
 * and those visitors must still be counted here.
 *
 * ⚠️ NEVER LOAD-BEARING: every path swallows its errors, like `trackEvent`.
 * `lib/supabase` is imported lazily, so the marketing pages that call
 * `trackEvent` do not load the Supabase client just to report an event.
 */
import type { AnalyticsEventName, AnalyticsParams } from "./analytics";

export const FUNNEL_WINDOW_DAYS = 14;

export const MIRRORED_EVENTS: ReadonlySet<AnalyticsEventName> = new Set<AnalyticsEventName>([
  "sign_up",
  "login",
  "app_view",
  "scan_started",
  "scan_completed",
  "scan_blocked",
  "tailor_started",
  "job_alert_enabled",
]);

const SEEN_VIEWS_KEY = "rn_funnel_views_v1";

/** True when an account created at `createdAt` is still inside the window. */
export function inFunnelWindow(createdAt: string | null | undefined, now: number): boolean {
  if (!createdAt) return false;
  const t = Date.parse(createdAt);
  if (!Number.isFinite(t)) return false;
  return now - t >= 0 && now - t < FUNNEL_WINDOW_DAYS * 86_400_000;
}

/**
 * True the first time a screen is reported in this tab, false after. Storage
 * that cannot be read counts as not seen: one extra row beats a lost one.
 */
export function firstViewInTab(view: string): boolean {
  try {
    const raw = sessionStorage.getItem(SEEN_VIEWS_KEY);
    const seen: string[] = raw ? (JSON.parse(raw) as string[]) : [];
    if (seen.includes(view)) return false;
    seen.push(view);
    sessionStorage.setItem(SEEN_VIEWS_KEY, JSON.stringify(seen.slice(-50)));
    return true;
  } catch {
    return true;
  }
}

function cleanProps(params?: AnalyticsParams): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  if (!params) return out;
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined) continue;
    // Bound a free-text value (an error message) so a row stays small.
    out[k] = typeof v === "string" ? v.slice(0, 200) : v;
  }
  return out;
}

/**
 * Copy one event to `client_events` when the rules above allow it.
 * Resolves to whether a row was written; never throws.
 */
export async function mirrorFunnelEvent(
  name: AnalyticsEventName,
  params?: AnalyticsParams,
  now: number = Date.now(),
): Promise<boolean> {
  try {
    if (!MIRRORED_EVENTS.has(name)) return false;
    if (typeof window === "undefined") return false;
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return false;
    const { getSupabaseClient } = await import("./supabase");
    const db = getSupabaseClient();
    const { data: { session } } = await db.auth.getSession();
    const user = session?.user;
    if (!user?.id || !inFunnelWindow(user.created_at, now)) return false;
    const props = cleanProps(params);
    if (name === "app_view" && !firstViewInTab(String(props.view ?? ""))) return false;
    props.path = window.location.pathname;
    const { error } = await db.from("client_events").insert({ event: name, props });
    return !error;
  } catch {
    return false;
  }
}
