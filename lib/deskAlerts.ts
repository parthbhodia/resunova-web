/**
 * "Someone at X can refer you now": following a company on the referral
 * directory, and the bell rows for desks that opened.
 *
 * The email half lives in the database and the API: migration 075's trigger
 * queues one email per follow when a desk opens, and the outbox drain sends it.
 * This module is the web half: the follow itself, and what the bell shows.
 *
 * Two kinds of bell row, both from the last DESK_ALERT_WINDOW_DAYS:
 *   - a desk that opened at a company you follow: "Someone at X can refer you now"
 *   - any other new desk:                         "New referral desk at X"
 * Never your own desk. Ids start with DESK_ALERT_PREFIX, which is NOT the
 * referral prefix, so opening the bell writes them to dismissed_notices like
 * the product's own notices, and a dismissed row stays gone.
 *
 * Every read fails quiet (an empty list): a missing table before migration 075
 * is applied, or an outage, leaves the bell exactly as it was.
 */
import { getSupabaseClient } from "@/lib/supabase";
import { clip, joinNonEmpty, referrerPublicPath, slugifyPart } from "@/lib/companyReferrers";
import type { AppNotification } from "@/lib/productNotices";

export const DESK_ALERT_PREFIX = "desk:";
export const DESK_ALERT_WINDOW_DAYS = 14;
/** The bell is a list of news, not a directory. */
export const DESK_ALERT_MAX_ROWS = 5;

export type NewDesk = {
  id: string;
  company: string;
  companySlug: string;
  displayName: string;
  title: string;
  slug: string;
  createdAt: string;
};

export type DeskFollow = {
  companySlug: string;
  company: string;
  notifiedAt: string | null;
  notifiedReferrerSlug: string | null;
};

/**
 * Whether a desk at `deskSlug` answers a follow of `followSlug`.
 *
 * ⚠️ The same rule as the trigger in migration 075: equal, or the desk's slug
 * starts with the follow's plus a hyphen ("stripe" matches "stripe-inc", never
 * "stripes"). Change one and change the other.
 */
export function deskMatchesFollow(deskSlug: string, followSlug: string): boolean {
  if (!deskSlug || !followSlug) return false;
  return deskSlug === followSlug || deskSlug.startsWith(`${followSlug}-`);
}

function since(now: number, days: number): number {
  return now - days * 24 * 60 * 60 * 1000;
}

function inWindow(iso: string | null | undefined, now: number): boolean {
  if (!iso) return false;
  const t = Date.parse(iso);
  return Number.isFinite(t) && t >= since(now, DESK_ALERT_WINDOW_DAYS) && t <= now + 5 * 60_000;
}

/** Bell rows for desks that opened recently. Pure, so it is tested directly. */
export function deskAlertItems(input: {
  desks: readonly NewDesk[];
  follows: readonly DeskFollow[];
  dismissedIds: readonly string[];
  now?: number;
}): AppNotification[] {
  const now = input.now ?? Date.now();
  const dismissed = new Set(input.dismissedIds);
  const rows: AppNotification[] = [];
  const seenSlugs = new Set<string>();

  const followed = (deskSlug: string) => input.follows.find((f) => deskMatchesFollow(deskSlug, f.companySlug));

  const desks = [...input.desks]
    .filter((d) => d.company.trim() && inWindow(d.createdAt, now))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  for (const desk of desks) {
    const id = `${DESK_ALERT_PREFIX}${desk.id}`;
    if (dismissed.has(id)) continue;
    const follow = followed(desk.companySlug);
    const who = joinNonEmpty(", ", desk.displayName, desk.title);
    rows.push({
      id,
      kind: "referral",
      title: follow ? `Someone at ${desk.company} can refer you now` : `New referral desk at ${desk.company}`,
      body: who ? `${who} opened a referral desk.` : "A referral desk just opened.",
      href: desk.slug ? referrerPublicPath(desk.slug) : "/refer/",
      at: desk.createdAt,
    });
    if (desk.slug) seenSlugs.add(desk.slug);
  }

  // A follow can also be answered by a desk that is not new (one switched back
  // on, or moved to that company). Its row comes from the follow itself.
  for (const follow of input.follows) {
    if (!follow.notifiedAt || !inWindow(follow.notifiedAt, now)) continue;
    const slug = follow.notifiedReferrerSlug || "";
    if (slug && seenSlugs.has(slug)) continue;
    const id = `${DESK_ALERT_PREFIX}follow:${follow.companySlug}`;
    if (dismissed.has(id)) continue;
    const company = follow.company.trim() || follow.companySlug;
    rows.push({
      id,
      kind: "referral",
      title: `Someone at ${company} can refer you now`,
      body: "A referral desk opened at a company you follow.",
      href: slug ? referrerPublicPath(slug) : "/refer/",
      at: follow.notifiedAt,
    });
  }

  rows.sort((a, b) => Date.parse(b.at ?? "") - Date.parse(a.at ?? ""));
  return rows.slice(0, DESK_ALERT_MAX_ROWS);
}

/** Open desks created in the window, not the reader's own. Empty on any failure. */
export async function fetchNewOpenDesks(userId: string, now: number = Date.now()): Promise<NewDesk[]> {
  try {
    const { data, error } = await getSupabaseClient()
      .from("company_referrers")
      .select("id, company, company_slug, display_name, title, slug, created_at")
      .eq("open_to_refer", true)
      .neq("user_id", userId)
      .gte("created_at", new Date(since(now, DESK_ALERT_WINDOW_DAYS)).toISOString())
      .order("created_at", { ascending: false })
      .limit(20);
    if (error || !Array.isArray(data)) return [];
    return data.map((r: Record<string, unknown>) => ({
      id: String(r.id ?? ""),
      company: String(r.company ?? ""),
      companySlug: String(r.company_slug ?? ""),
      displayName: String(r.display_name ?? ""),
      title: String(r.title ?? ""),
      slug: String(r.slug ?? ""),
      createdAt: String(r.created_at ?? ""),
    })).filter((d) => d.id);
  } catch {
    return [];
  }
}

/** The reader's follows. Empty on any failure, including before migration 075. */
export async function fetchMyDeskFollows(): Promise<DeskFollow[]> {
  try {
    const { data, error } = await getSupabaseClient()
      .from("referral_desk_watches")
      .select("company_slug, company, notified_at, notified_referrer_slug")
      .limit(50);
    if (error || !Array.isArray(data)) return [];
    return data.map((r: Record<string, unknown>) => ({
      companySlug: String(r.company_slug ?? ""),
      company: String(r.company ?? ""),
      notifiedAt: typeof r.notified_at === "string" ? r.notified_at : null,
      notifiedReferrerSlug: typeof r.notified_referrer_slug === "string" ? r.notified_referrer_slug : null,
    })).filter((f) => f.companySlug);
  } catch {
    return [];
  }
}

export type FollowOutcome = "followed" | "already" | "sign_in" | "limit" | "invalid" | "unavailable" | "error";

/** PostgREST and Postgres codes for "that table does not exist" (before migration 075). */
const MISSING_TABLE = new Set(["PGRST205", "42P01"]);

/** Follow a company by name. The slug is the one company_referrers uses. */
export async function followCompany(company: string): Promise<FollowOutcome> {
  const name = clip(company.trim(), 120);
  const slug = slugifyPart(name);
  if (!slug) return "invalid";
  try {
    const supabase = getSupabaseClient();
    const { data: session } = await supabase.auth.getSession();
    if (!session.session?.user?.id) return "sign_in";
    const { error } = await supabase.from("referral_desk_watches").insert({ company_slug: slug, company: name });
    if (!error) return "followed";
    if (error.code === "23505") return "already";
    if (error.code === "P0001") return "limit";
    if (error.code && MISSING_TABLE.has(error.code)) return "unavailable";
    return "error";
  } catch {
    return "error";
  }
}

/** What to say after a follow. Null for the outcomes that open the sign-in dialog instead. */
export function followOutcomeMessage(outcome: FollowOutcome, company: string): string | null {
  switch (outcome) {
    case "followed":
      return `Done. When someone at ${company} opens a referral desk, we'll email you once and it will show in your notifications.`;
    case "already":
      return `You already follow ${company}. We'll email you when someone there can refer you.`;
    case "limit":
      return "You follow 50 companies, the most we allow.";
    case "unavailable":
      return "Following companies isn't switched on yet. Try again later.";
    case "invalid":
      return "Type a company name to follow it.";
    case "error":
      return "Couldn't save that. Try again.";
    case "sign_in":
      return null;
  }
}
