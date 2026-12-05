/**
 * In-app notices: a one-time What's new card, and a toast when someone asks
 * a signed-up referrer for a referral. Email prefs are a separate channel.
 */
import type { CompanyReferralRequest } from "@/lib/companyReferrers";
import { getSupabaseClient } from "@/lib/supabase";
import { fetchMyReferralRewards, rewardDaysLabel, rewardToastCopy, type RewardEntry } from "@/lib/referralRewards";

export const DISMISSED_NOTICES_KEY = "rn_dismissed_notices_v1";
export const LAST_SEEN_REFERRAL_KEY = "rn_last_seen_referral_at_v1";
export const LAST_SEEN_SENT_REFERRAL_KEY = "rn_last_seen_sent_referral_at_v1";
export const TOASTED_REFERRAL_KEY = "rn_toasted_referral_ids_v1";
export const TOASTED_SENT_REFERRAL_KEY = "rn_toasted_sent_referral_ids_v1";
export const TOASTED_REWARD_KEY = "rn_toasted_reward_ids_v1";
/** Notices whose toast already fired. NOT the same as dismissed: see readToastedNoticeIds. */
export const TOASTED_NOTICE_KEY = "rn_toasted_notices_v1";
export const REFERRAL_INBOX_POLL_MS = 60_000;

/**
 * Bell rows for referrals are transient: they clear when the inbox is opened,
 * not by being dismissed. ⚠️ NotificationBell keys its "persist a dismissal"
 * branch off this prefix — it used to compare against two fixed ids, which a
 * per-row id would silently fall through, writing every referral into the
 * user's `dismissed_notices` jsonb forever.
 */
export const REFERRAL_ITEM_PREFIX = "referral:";
const REFERRAL_HREF = "/profile?tab=referrals";

export type ProductNotice = {
  id: string;
  title: string;
  body: string;
  href: string;
  cta: string;
  /**
   * When it went live, ISO. Present for an announcement written in the admin
   * dashboard (its `starts_at`); ABSENT for one written in code below, because
   * "since the release that shipped this array" is not a time anyone means.
   * Optional on purpose: the bell renders a timestamp only where one exists.
   */
  at?: string;
};

export const PRODUCT_NOTICES: ProductNotice[] = [
  {
    id: "company-referrals-2026-10",
    title: "Refer candidates at your company",
    body: "Sign up on your profile, share a private link, and review people who ask you for a referral.",
    href: "/profile?tab=referrals",
    cta: "Try it",
  },
];

export type NoticeState = {
  dismissedIds: string[];
  lastSeenReferralAt: string | null;
};

export type ReferralAlertSnapshot = {
  unread: number;
  company: string;
};

export type ReferralToastDecision = {
  toast: { title: string; description: string } | null;
  newlyToasted: string[];
  markSeen: boolean;
};

const EMPTY_ALERT: ReferralAlertSnapshot = { unread: 0, company: "" };
let alertSnapshot: ReferralAlertSnapshot = EMPTY_ALERT;
const alertListeners = new Set<(snapshot: ReferralAlertSnapshot) => void>();
let inboxOpen = false;
const inboxRefreshers = new Set<() => void>();
const sentRefreshers = new Set<() => void>();

/**
 * The notice the BELL should carry: the first one this person has not
 * dismissed. Announcements from the admin dashboard come first (newest first,
 * as read), then the notices written in code above.
 *
 * ⚠️ Dismissal only. A notice whose toast has already fired still belongs in
 * the inbox; see pendingToastNotice for the other half.
 */
export function pendingProductNotice(
  dismissedIds: readonly string[],
  announcements: readonly ProductNotice[] = [],
): ProductNotice | null {
  return [...announcements, ...PRODUCT_NOTICES].find((notice) => !dismissedIds.includes(notice.id)) ?? null;
}

/**
 * The notice the TOAST should interrupt with: the bell's notice, unless it has
 * already interrupted this browser once.
 *
 * Deriving it from the bell's notice rather than scanning the list again keeps
 * one ordering rule. A toast can never show something the bell is not also
 * carrying, which is what makes "I saw a toast but the bell is empty"
 * unexpressible.
 */
export function pendingToastNotice(
  bellNotice: ProductNotice | null,
  toastedIds: readonly string[],
): ProductNotice | null {
  if (!bellNotice) return null;
  return toastedIds.includes(bellNotice.id) ? null : bellNotice;
}

/**
 * What SORT of thing a bell row is, which is the one question its words answer
 * only after you have read them.
 *
 * Deliberately coarse. "Someone asked you for a referral" and "you were
 * referred" are different directions, and their TITLES already say so — the
 * icon's job is the altitude above that: is this product news, or is this about
 * a referral. Splitting it finer would add a channel the words already carry.
 */
export type NotificationKind = "announcement" | "referral";

export type AppNotification = {
  id: string;
  title: string;
  body: string;
  href: string;
  kind: NotificationKind;
  /**
   * ISO, and absent wherever the source genuinely has no single time: a notice
   * written in code, or the rewards row, which aggregates N awards. Never
   * invented — a made-up timestamp on a notification is worse than none.
   */
  at?: string;
};

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/**
 * "2h ago" for a bell row, or null when there is nothing honest to say.
 *
 * ⚠️ A ROW A FEW MINUTES IN THE FUTURE IS CLOCK SKEW, NOT A SCHEDULED ITEM.
 * RLS only ever returns announcements that are live right now, so `starts_at`
 * ahead of the browser's clock means the two clocks disagree; reading it as
 * "in 3 minutes" would be the only wrong thing on the row. Further ahead than
 * the tolerance and we say nothing rather than guess.
 */
export function relativeTime(iso: string | null | undefined, now: number = Date.now()): string | null {
  if (typeof iso !== "string") return null;
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return null;
  const delta = now - then;
  if (delta < -5 * MINUTE_MS) return null;
  if (delta < MINUTE_MS) return "Just now";
  if (delta < HOUR_MS) return `${Math.floor(delta / MINUTE_MS)}m ago`;
  if (delta < DAY_MS) return `${Math.floor(delta / HOUR_MS)}h ago`;
  if (delta < 2 * DAY_MS) return "Yesterday";
  if (delta < 7 * DAY_MS) return `${Math.floor(delta / DAY_MS)}d ago`;
  return new Date(then).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/** The moment an inbox row is news: when it was nudged, else when it arrived. */
function referralRowAt(row: CompanyReferralRequest, isNudge: boolean): string | undefined {
  const at = isNudge ? row.lastNudgedAt || row.createdAt : row.createdAt;
  return typeof at === "string" && at ? at : undefined;
}

export type NotificationFeed = {
  count: number;
  items: AppNotification[];
};

const EMPTY_FEED: NotificationFeed = { count: 0, items: [] };

function finiteCount(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return 0;
  return Math.floor(value);
}

/**
 * The bell's list, one row per thing that happened.
 *
 * ⚠️ WHY THIS TAKES ROWS AND NOT COUNTS. It used to take `inboxUnread` and
 * `outcomeUnread` numbers, which made it a counter formatter: the only sentence
 * it could write was "A request you sent was updated (reviewing, referred, or
 * declined)". That enumerates the possibilities instead of naming the one that
 * happened, so BEING REFERRED AND BEING DECLINED RENDERED AS THE IDENTICAL
 * STRING — the best and the worst news in the product, indistinguishable, in a
 * list whose whole job is to tell them apart. The rows were in the caller all
 * along and were thrown away before this was called.
 *
 * A list is a list: one entry per referral, each naming the step it reached.
 */
export function notificationFeed(input: {
  notice: ProductNotice | null;
  /** Unread asks on the user's own referrer desk. */
  inboxRows?: readonly CompanyReferralRequest[];
  /** The desk's company, for "asked you for a referral at X". */
  inboxCompany?: string;
  /** Watermark, so an ask that is really a nudge can say so. */
  inboxLastSeenAt?: string | null;
  /** Unseen status changes on requests the user SENT. */
  outcomeRows?: readonly ReferralOutcome[];
  /** Live (non-revoked) ledger rows, for the rewards row on the bell. */
  rewardUnread?: number | undefined;
  rewardDays?: number | undefined;
  /**
   * Referral desks that opened recently (lib/deskAlerts.ts). Built there and
   * passed through, so the follow rule and the 14-day window live in one place.
   */
  deskItems?: readonly AppNotification[];
}): NotificationFeed {
  const items: AppNotification[] = [];
  if (input.notice) {
    items.push({
      id: input.notice.id,
      title: input.notice.title,
      body: input.notice.body,
      href: input.notice.href,
      kind: "announcement",
      at: input.notice.at,
    });
  }

  const inboxRows = input.inboxRows ?? [];
  for (const row of inboxRows) {
    const isNudge = isFreshReferralNudge(row, input.inboxLastSeenAt ?? null);
    const copy = inboxNotificationCopy(row, input.inboxCompany ?? "", isNudge);
    items.push({
      id: `${REFERRAL_ITEM_PREFIX}inbox:${row.id}`,
      href: REFERRAL_HREF,
      kind: "referral",
      at: referralRowAt(row, isNudge),
      ...copy,
    });
  }

  const outcomeRows = input.outcomeRows ?? [];
  for (const row of outcomeRows) {
    items.push({
      id: `${REFERRAL_ITEM_PREFIX}outcome:${row.id}:${row.status}`,
      href: REFERRAL_HREF,
      kind: "referral",
      at: row.updatedAt || row.createdAt || undefined,
      ...outcomeNotificationCopy(row),
    });
  }

  const deskItems = input.deskItems ?? [];
  items.push(...deskItems);

  const rewardUnread = finiteCount(input.rewardUnread);
  if (rewardUnread > 0) {
    const days = finiteCount(input.rewardDays);
    items.push({
      // On the referral prefix, NOT main's fixed "referral-rewards": the bell
      // decides what is dismissible by this prefix alone, so one rule covers
      // every live-fed referral row instead of a prefix plus a hand-kept set.
      id: `${REFERRAL_ITEM_PREFIX}rewards`,
      title: rewardUnread === 1 ? "Referral reward earned" : `${rewardUnread} referral rewards`,
      body: days > 0
        ? `${rewardDaysLabel(days)} from referrals so far.`
        : "You earned Pro days by referring candidates.",
      href: REFERRAL_HREF,
      kind: "referral",
      // No `at` on purpose: this row stands for N awards, so there is no one
      // moment it happened. Stamping it with the newest would date the row by
      // its most recent member and read as the time of all of them.
    });
  }

  return {
    count: (input.notice ? 1 : 0) + inboxRows.length + outcomeRows.length + deskItems.length + rewardUnread,
    items,
  };
}

let feedSnapshot: NotificationFeed = EMPTY_FEED;
const feedListeners = new Set<(feed: NotificationFeed) => void>();

export function publishNotificationFeed(next: NotificationFeed) {
  feedSnapshot = next;
  feedListeners.forEach((listener) => listener(feedSnapshot));
}

export function subscribeNotificationFeed(listener: (feed: NotificationFeed) => void): () => void {
  feedListeners.add(listener);
  listener(feedSnapshot);
  return () => {
    feedListeners.delete(listener);
  };
}

/* ── Referral rewards: bell + toast ────────────────────────────────────── */

/**
 * Keys off `kind:status` rather than id alone, so a reward that lands as
 * `pending` and then settles to `granted` is a second notification, not a
 * repeat of the first. It is the transition that carries the news: pending
 * means the trigger recorded the award, granted means the subscription was
 * actually extended.
 */
export function rewardNotificationId(entry: { id: string; kind: string; status: string }): string {
  return `${entry.id || entry.kind}:${entry.kind}:${entry.status}`;
}

/**
 * One bell row per user, not per award. A referrer who earned four rewards in
 * an hour gets "4 referral rewards" rather than four rows, because the bell is
 * a list of things to look at and four identical rows is a worse version of a
 * count.
 */
export function rewardFeed(
  entries: ReadonlyArray<{ id?: string; kind: string; status: string; days?: number | null }>,
  /** Rows the rewards card has already shown. Seen rows keep their days but leave the badge. */
  seenIds: readonly string[] = [],
): {
  count: number;
  days: number;
  unseen: boolean;
} {
  const live = entries.filter((entry) => entry.status !== "revoked");
  const days = live.reduce(
    (total, entry) => total + Math.max(0, Number(entry.days) || 0),
    0,
  );
  const seen = new Set(seenIds);
  const unseen = live.filter(
    (entry) =>
      !seen.has(
        rewardNotificationId({
          id: entry.id ?? "",
          kind: entry.kind,
          status: entry.status,
        }),
      ),
  );
  return { count: unseen.length, days, unseen: unseen.length > 0 };
}

let rewardToastSlot: { title: string; description: string } | null = null;
const rewardToastListeners = new Set<(toast: { title: string; description: string } | null) => void>();

export function publishRewardToast(toast: { title: string; description: string } | null) {
  rewardToastSlot = toast;
  rewardToastListeners.forEach((listener) => listener(rewardToastSlot));
}

export function subscribeRewardToast(
  listener: (toast: { title: string; description: string } | null) => void,
): () => void {
  rewardToastListeners.add(listener);
  listener(rewardToastSlot);
  return () => {
    rewardToastListeners.delete(listener);
  };
}

/**
 * Load the caller's rewards and toast the newest one they have not seen.
 *
 * Two rules, both about not crying wolf:
 *
 *   * the interview award outranks the referred one, because it is the event a
 *     referrer actually wants to know about and the other is near-automatic;
 *   * a reward that arrives while the rewards card is on screen is not toasted,
 *     because the user is already looking at it.
 */
export async function maybeToastNewReward(opts: {
  alreadySeen: readonly string[];
  visible: boolean;
}): Promise<{ entry: RewardEntry; toast: { title: string; description: string } } | null> {
  if (opts.visible) return null;
  const result = await fetchMyReferralRewards();
  if (!result.ok) return null;
  const entries = result.data;
  if (entries.length === 0) return null;

  const seen = new Set(opts.alreadySeen);
  const unseen = entries.filter((entry) => !seen.has(rewardNotificationId(entry)));
  if (unseen.length === 0) return null;

  const interview = unseen.find((entry) => entry.kind === "interview");
  const entry = interview ?? unseen[0];
  return { entry, toast: rewardToastCopy(entry) };
}

function seenCutoff(lastSeenAt: string | null): number {
  const seenMs = lastSeenAt ? Date.parse(lastSeenAt) : Number.NEGATIVE_INFINITY;
  return Number.isFinite(seenMs) ? seenMs : Number.NEGATIVE_INFINITY;
}

export function isFreshReferralNudge(row: CompanyReferralRequest, lastSeenAt: string | null): boolean {
  if (row.status !== "requested" && row.status !== "reviewing") return false;
  const nudged = row.lastNudgedAt ? Date.parse(row.lastNudgedAt) : NaN;
  return Number.isFinite(nudged) && nudged > seenCutoff(lastSeenAt);
}

function isFreshAsk(row: CompanyReferralRequest, lastSeenAt: string | null): boolean {
  if (row.source !== "request" || row.status !== "requested") return false;
  const created = Date.parse(row.createdAt);
  return Number.isFinite(created) && created > seenCutoff(lastSeenAt);
}

/** New asks, plus nudges, that arrived after the referrer last opened the inbox. */
export function unreadReferralRequests(
  rows: readonly CompanyReferralRequest[] | null | undefined,
  lastSeenAt: string | null,
): CompanyReferralRequest[] {
  if (!rows) return [];
  return rows
    .filter((row) => isFreshAsk(row, lastSeenAt) || isFreshReferralNudge(row, lastSeenAt))
    .sort((a, b) => {
      const aMs = Math.max(Date.parse(a.createdAt) || 0, a.lastNudgedAt ? Date.parse(a.lastNudgedAt) || 0 : 0);
      const bMs = Math.max(Date.parse(b.createdAt) || 0, b.lastNudgedAt ? Date.parse(b.lastNudgedAt) || 0 : 0);
      return bMs - aMs;
    });
}

export function referralAlertCopy(
  rows: readonly CompanyReferralRequest[],
  company: string,
): { title: string; description: string } {
  const name = rows[0]?.candidateName?.trim() || "Someone";
  const place = company.trim() ? ` at ${company.trim()}` : "";
  if (rows.length <= 1) {
    return {
      title: "New referral request",
      description: `${name} asked you for a referral${place}.`,
    };
  }
  const others = rows.length - 1;
  return {
    title: "New referral requests",
    description: `${name} and ${others} ${others === 1 ? "other" : "others"} asked you for a referral${place}.`,
  };
}

export function nudgeAlertCopy(
  rows: readonly CompanyReferralRequest[],
): { title: string; description: string } {
  const name = rows[0]?.candidateName?.trim() || "Someone";
  const role = rows[0]?.role?.trim();
  const about = role ? ` about ${role}` : "";
  if (rows.length <= 1) {
    return {
      title: "Referral nudge",
      description: `${name} nudged you${about}.`,
    };
  }
  const others = rows.length - 1;
  return {
    title: "Referral nudges",
    description: `${name} and ${others} ${others === 1 ? "other" : "others"} nudged you.`,
  };
}

export type ReferralOutcome = {
  id: string;
  status: string;
  role: string;
  referrerName: string;
  referrerCompany: string;
  updatedAt?: string;
  createdAt: string;
};

const OUTCOME_STATUSES = new Set(["reviewing", "referred", "declined"]);

export function unseenReferralOutcomes<T extends ReferralOutcome>(
  rows: readonly T[],
  lastSeenAt: string | null,
): T[] {
  const cutoff = seenCutoff(lastSeenAt);
  return (rows ?? []).filter((row) => {
    if (!OUTCOME_STATUSES.has(row.status)) return false;
    const updated = Date.parse(row.updatedAt || row.createdAt);
    return Number.isFinite(updated) && updated > cutoff;
  });
}

/** Who/what/where for one outcome row, with every part allowed to be missing. */
function outcomeParts(row: ReferralOutcome) {
  const who = row.referrerName.trim() || "Your referrer";
  const role = row.role.trim() || "the role";
  const company = row.referrerCompany.trim();
  // `company_referrers.company` is `text not null default ''`, so an untitled
  // desk would otherwise render a dangling " at ".
  const place = company ? ` at ${company}` : "";
  return { who, role, company, place };
}

/**
 * ONE bell row, naming the step this referral actually reached.
 *
 * ⚠️ The title carries the STEP and the body carries the detail, because the
 * title is what someone scans in a list. "Referral update" over three rows tells
 * you only that something happened three times.
 */
export function outcomeNotificationCopy(row: ReferralOutcome): { title: string; body: string } {
  const { who, role, place } = outcomeParts(row);
  if (row.status === "referred") {
    return { title: "You were referred", body: `${who} marked you as referred for ${role}${place}.` };
  }
  if (row.status === "declined") {
    return { title: "Referral declined", body: `${who} declined your referral request for ${role}${place}.` };
  }
  return { title: "Now being reviewed", body: `${who} is reviewing your referral request for ${role}${place}.` };
}

/** ONE bell row for an ask landing on the user's own desk. */
export function inboxNotificationCopy(
  row: CompanyReferralRequest,
  company: string,
  isNudge: boolean,
): { title: string; body: string } {
  const name = row.candidateName?.trim() || "Someone";
  const role = row.role?.trim();
  const about = role ? ` for ${role}` : "";
  const place = company.trim() ? ` at ${company.trim()}` : "";
  // A nudge is a second ask about something already sitting in the inbox, and
  // saying so is the difference between "act now" and "this is new".
  if (isNudge) {
    return { title: "Referral nudge", body: `${name} nudged you${about}${place}.` };
  }
  return { title: "New referral request", body: `${name} asked you for a referral${about}${place}.` };
}

/** Group outcomes by the step they reached, strongest news first. */
function stepSummary(rows: readonly ReferralOutcome[]): string {
  const order: Array<[string, string]> = [
    ["referred", "Referred"],
    ["declined", "Declined"],
    ["reviewing", "Reviewing"],
  ];
  const clauses: string[] = [];
  for (const [status, verb] of order) {
    const matching = rows.filter((row) => row.status === status);
    if (matching.length === 0) continue;
    // Prefer the company as the discriminator — someone with several open asks
    // has them at several companies — and fall back to the role.
    const labels = Array.from(new Set(matching.map((row) => {
      const { company, role } = outcomeParts(row);
      return company || role;
    })));
    const shown = labels.slice(0, 3);
    const rest = labels.length - shown.length;
    const list = shown.length === 1
      ? shown[0]
      : `${shown.slice(0, -1).join(", ")} and ${shown[shown.length - 1]}`;
    clauses.push(`${verb} at ${list}${rest > 0 ? ` and ${rest} more` : ""}`);
  }
  return clauses.join(". ") + ".";
}

export function outcomeToastCopy(rows: readonly ReferralOutcome[]): { title: string; description: string } {
  if (rows.length !== 1) {
    // ⚠️ NOT "N of your referral requests were updated". That sentence is the
    // same for three referrals and three declines.
    return { title: "Referral updates", description: stepSummary(rows) };
  }
  const copy = outcomeNotificationCopy(rows[0]);
  // One producer for the bell row and the toast, so they cannot drift.
  return { title: copy.title, description: copy.body };
}

export function outcomeToastIds(rows: readonly ReferralOutcome[]): string[] {
  return rows.map((row) => `${row.id}:${row.status}`);
}

export function referralIdsToToast(
  unread: readonly { id: string }[],
  alreadyToasted: readonly string[],
): string[] {
  const seen = new Set(alreadyToasted);
  return unread.map((row) => row.id).filter((id) => id && !seen.has(id));
}

/** Inbox-open suppresses the toast and marks the desk seen. Otherwise toast each id once. */
export function referralToastForUnread(
  unread: readonly CompanyReferralRequest[],
  alreadyToasted: readonly string[],
  company: string,
  inboxIsOpen: boolean,
  lastSeenAt: string | null = null,
): ReferralToastDecision {
  if (inboxIsOpen) {
    return { toast: null, newlyToasted: [], markSeen: unread.length > 0 };
  }
  const newlyToasted = referralIdsToToast(unread, alreadyToasted);
  if (newlyToasted.length === 0) {
    return { toast: null, newlyToasted: [], markSeen: false };
  }
  const fresh = unread.filter((row) => newlyToasted.includes(row.id));
  const nudges = fresh.filter((row) => isFreshReferralNudge(row, lastSeenAt));
  const newest = fresh[0];
  const toast = newest && isFreshReferralNudge(newest, lastSeenAt) && nudges.length > 0
    ? nudgeAlertCopy(nudges)
    : referralAlertCopy(fresh.filter((row) => isFreshAsk(row, lastSeenAt)).length
      ? fresh.filter((row) => isFreshAsk(row, lastSeenAt))
      : fresh, company);
  return { toast, newlyToasted, markSeen: false };
}

export function outcomeToastForUnseen(
  unseen: readonly ReferralOutcome[],
  alreadyToasted: readonly string[],
  trackerOpen: boolean,
): ReferralToastDecision {
  if (trackerOpen) {
    return { toast: null, newlyToasted: [], markSeen: unseen.length > 0 };
  }
  const ids = outcomeToastIds(unseen);
  const newlyToasted = referralIdsToToast(ids.map((id) => ({ id })), alreadyToasted);
  if (newlyToasted.length === 0) {
    return { toast: null, newlyToasted: [], markSeen: false };
  }
  const fresh = unseen.filter((row) => newlyToasted.includes(`${row.id}:${row.status}`));
  return {
    toast: outcomeToastCopy(fresh),
    newlyToasted,
    markSeen: false,
  };
}

export function getReferralAlertSnapshot(): ReferralAlertSnapshot {
  return alertSnapshot;
}

export function publishReferralAlerts(next: ReferralAlertSnapshot) {
  alertSnapshot = next;
  alertListeners.forEach((listener) => listener(alertSnapshot));
}

export function subscribeReferralAlerts(listener: (snapshot: ReferralAlertSnapshot) => void): () => void {
  alertListeners.add(listener);
  listener(alertSnapshot);
  return () => {
    alertListeners.delete(listener);
  };
}

export function setReferralInboxOpen(open: boolean) {
  inboxOpen = open;
}

export function isReferralInboxOpen(): boolean {
  return inboxOpen;
}

export function onReferralInboxRefresh(listener: () => void): () => void {
  inboxRefreshers.add(listener);
  return () => {
    inboxRefreshers.delete(listener);
  };
}

export function requestReferralInboxRefresh() {
  inboxRefreshers.forEach((listener) => listener());
}

export function onSentReferralRefresh(listener: () => void): () => void {
  sentRefreshers.add(listener);
  return () => {
    sentRefreshers.delete(listener);
  };
}

export function requestSentReferralRefresh() {
  sentRefreshers.forEach((listener) => listener());
}

function readStringList(storage: Storage, key: string): string[] {
  try {
    const raw = storage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

export function readDismissedNoticeIds(): string[] {
  if (typeof window === "undefined") return [];
  return readStringList(window.localStorage, DISMISSED_NOTICES_KEY);
}

export function rememberDismissedNotice(id: string): string[] {
  const next = Array.from(new Set([...readDismissedNoticeIds(), id]));
  try {
    window.localStorage.setItem(DISMISSED_NOTICES_KEY, JSON.stringify(next));
  } catch {
    /* private mode */
  }
  return next;
}

/**
 * Notices whose TOAST has already interrupted this reader.
 *
 * ⚠️ THIS IS NOT DISMISSAL, AND THE DIFFERENCE IS THE BUG IT FIXES. Closing a
 * toast used to call persistDismissedNotice, the identical function the bell
 * calls when you dismiss from the inbox, so shutting an interruption silently
 * emptied the inbox of that item. A founder posted an announcement, closed its
 * toast, and the bell was blank from then on: "the notification is not
 * working."
 *
 * Referrals already had this split (TOASTED_REFERRAL_KEY and friends) and
 * announcements never got it. Toasted = stop interrupting me. Dismissed =
 * remove it from my inbox. Only the second is a decision about the item.
 *
 * Local only, like the other TOASTED_* keys: being interrupted is a property
 * of this browser, not of the account.
 */
export function readToastedNoticeIds(): string[] {
  if (typeof window === "undefined") return [];
  return readStringList(window.localStorage, TOASTED_NOTICE_KEY);
}

export function rememberToastedNotice(id: string): string[] {
  const next = Array.from(new Set([...readToastedNoticeIds(), id]));
  try {
    window.localStorage.setItem(TOASTED_NOTICE_KEY, JSON.stringify(next));
  } catch {
    /* private mode */
  }
  return next;
}

export function readLastSeenReferralAt(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(LAST_SEEN_REFERRAL_KEY);
  } catch {
    return null;
  }
}

export function rememberLastSeenReferralAt(iso: string) {
  try {
    window.localStorage.setItem(LAST_SEEN_REFERRAL_KEY, iso);
  } catch {
    /* private mode */
  }
}

export function readLastSeenSentReferralAt(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(LAST_SEEN_SENT_REFERRAL_KEY);
  } catch {
    return null;
  }
}

export function rememberLastSeenSentReferralAt(iso: string) {
  try {
    window.localStorage.setItem(LAST_SEEN_SENT_REFERRAL_KEY, iso);
  } catch {
    /* private mode */
  }
}

export function readToastedSentReferralIds(): string[] {
  if (typeof window === "undefined") return [];
  return readStringList(window.localStorage, TOASTED_SENT_REFERRAL_KEY);
}

export function rememberToastedSentReferralIds(ids: readonly string[]) {
  const next = Array.from(new Set([...readToastedSentReferralIds(), ...ids]));
  try {
    window.localStorage.setItem(TOASTED_SENT_REFERRAL_KEY, JSON.stringify(next));
  } catch {
    /* private mode */
  }
}

const sentSeenListeners = new Set<() => void>();

export function subscribeSentReferralSeen(listener: () => void): () => void {
  sentSeenListeners.add(listener);
  return () => {
    sentSeenListeners.delete(listener);
  };
}

export function readToastedReferralIds(): string[] {
  if (typeof window === "undefined") return [];
  return readStringList(window.localStorage, TOASTED_REFERRAL_KEY);
}

export function rememberToastedReferralIds(ids: readonly string[]) {
  const next = Array.from(new Set([...readToastedReferralIds(), ...ids]));
  try {
    window.localStorage.setItem(TOASTED_REFERRAL_KEY, JSON.stringify(next));
  } catch {
    /* private mode */
  }
}

export function readToastedRewardIds(): string[] {
  if (typeof window === "undefined") return [];
  return readStringList(window.localStorage, TOASTED_REWARD_KEY);
}

/**
 * Bounded. Unlike the referral toast keys, this one grows on its own (every
 * reward ever seen) rather than being cleared when a surface is opened, so it
 * keeps only the most recent slice. A referrer with years of history would
 * otherwise carry an unbounded array in localStorage.
 */
const REWARD_SEEN_LIMIT = 200;

export function rememberToastedRewardIds(ids: readonly string[]) {
  const next = Array.from(new Set([...ids, ...readToastedRewardIds()])).slice(0, REWARD_SEEN_LIMIT);
  try {
    window.localStorage.setItem(TOASTED_REWARD_KEY, JSON.stringify(next));
  } catch {
    /* private mode */
  }
}

const rewardsSeenListeners = new Set<() => void>();

export function onRewardsSeen(listener: () => void): () => void {
  rewardsSeenListeners.add(listener);
  return () => {
    rewardsSeenListeners.delete(listener);
  };
}

/**
 * The rewards card rendered these rows, so they are no longer news.
 *
 * Without this the badge counted every live ledger row forever: only a toast
 * ever wrote to the seen set, and the toast is suppressed while the card is on
 * screen. Recording the ids also lets the shell recolour the bell immediately
 * instead of waiting for its next poll.
 */
export function markRewardIdsSeen(ids: readonly string[]) {
  if (ids.length === 0) return;
  rememberToastedRewardIds(ids);
  rewardsSeenListeners.forEach((listener) => listener());
}

function laterIso(a: string | null, b: string | null): string | null {
  const am = a ? Date.parse(a) : NaN;
  const bm = b ? Date.parse(b) : NaN;
  if (!Number.isFinite(am) && !Number.isFinite(bm)) return null;
  if (!Number.isFinite(bm)) return a;
  if (!Number.isFinite(am)) return b;
  return am >= bm ? a! : b!;
}

function asStringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

export async function loadNoticeState(): Promise<NoticeState> {
  const local: NoticeState = {
    dismissedIds: readDismissedNoticeIds(),
    lastSeenReferralAt: readLastSeenReferralAt(),
  };
  try {
    const db = getSupabaseClient();
    const { data: { session } } = await db.auth.getSession();
    if (!session?.user?.id) return local;
    const { data, error } = await db
      .from("user_profiles")
      .select("dismissed_notices, last_seen_referral_at")
      .eq("user_id", session.user.id)
      .maybeSingle();
    if (error || !data) return local;
    const dismissedIds = Array.from(new Set([
      ...local.dismissedIds,
      ...asStringList(data.dismissed_notices),
    ]));
    const remoteSeen = typeof data.last_seen_referral_at === "string" ? data.last_seen_referral_at : null;
    const lastSeenReferralAt = laterIso(local.lastSeenReferralAt, remoteSeen);
    let lastSeenSent = readLastSeenSentReferralAt();
    try {
      const sent = await db
        .from("user_profiles")
        .select("last_seen_sent_referral_at")
        .eq("user_id", session.user.id)
        .maybeSingle();
      const remoteSent = typeof sent.data?.last_seen_sent_referral_at === "string"
        ? sent.data.last_seen_sent_referral_at
        : null;
      lastSeenSent = laterIso(lastSeenSent, remoteSent);
      if (lastSeenSent) window.localStorage.setItem(LAST_SEEN_SENT_REFERRAL_KEY, lastSeenSent);
    } catch {
      /* column may not be applied yet */
    }
    try {
      window.localStorage.setItem(DISMISSED_NOTICES_KEY, JSON.stringify(dismissedIds));
      if (lastSeenReferralAt) window.localStorage.setItem(LAST_SEEN_REFERRAL_KEY, lastSeenReferralAt);
      window.dispatchEvent(new Event("rn:notices-updated"));
    } catch {
      /* keep the in-memory merge */
    }
    return { dismissedIds, lastSeenReferralAt };
  } catch {
    return local;
  }
}

async function writeNoticeColumns(patch: Record<string, unknown>) {
  try {
    const db = getSupabaseClient();
    const sessionResult = await db.auth.getSession();
    const userId = sessionResult?.data?.session?.user?.id;
    if (!userId) return;
    const { error } = await db.from("user_profiles").upsert(
      {
        user_id: userId,
        ...patch,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );
    if (error) console.warn("[product_notices] save:", error.message);
  } catch (err) {
    console.warn("[product_notices] save:", err);
  }
}

export async function persistDismissedNotice(id: string): Promise<void> {
  const dismissedIds = rememberDismissedNotice(id);
  await writeNoticeColumns({ dismissed_notices: dismissedIds });
}

export async function persistLastSeenReferral(iso = new Date().toISOString()): Promise<void> {
  rememberLastSeenReferralAt(iso);
  try {
    window.localStorage.removeItem(TOASTED_REFERRAL_KEY);
  } catch {
    /* private mode */
  }
  publishReferralAlerts({ unread: 0, company: alertSnapshot.company });
  await writeNoticeColumns({ last_seen_referral_at: iso });
}

export async function persistLastSeenSentReferral(iso = new Date().toISOString()): Promise<void> {
  rememberLastSeenSentReferralAt(iso);
  try {
    window.localStorage.removeItem(TOASTED_SENT_REFERRAL_KEY);
  } catch {
    /* private mode */
  }
  sentSeenListeners.forEach((listener) => listener());
  await writeNoticeColumns({ last_seen_sent_referral_at: iso });
}
