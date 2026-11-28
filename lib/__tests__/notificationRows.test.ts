/**
 * A bell row says WHAT KIND of thing it is and WHEN it happened — and says
 * nothing about when where it genuinely does not know.
 *
 * ⚠️ The rule under test is the second half. `AppNotification.at` is optional
 * because two of the four row sources have no single time: a notice written in
 * PRODUCT_NOTICES (there is no date on a release) and the rewards row (it
 * stands for N awards). A fabricated timestamp is the one thing on a
 * notification that must never be invented, so "no time" has to survive all
 * the way to the renderer rather than being filled in with `now`.
 */
import { describe, expect, it } from "vitest";
import { announcementToNotice } from "@/lib/announcements";
import {
  PRODUCT_NOTICES,
  notificationFeed,
  relativeTime,
  type ProductNotice,
} from "@/lib/productNotices";

const NOW = Date.parse("2026-11-28T12:00:00Z");
const ago = (ms: number) => new Date(NOW - ms).toISOString();

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

const ANNOUNCEMENT: ProductNotice = {
  id: "announcement:abc",
  title: "Daily job alerts",
  body: "Up to 20 matched jobs in one email a day.",
  href: "/?view=jobs",
  cta: "Turn it on",
  at: ago(3 * HOUR),
};

describe("relativeTime", () => {
  it("names the band a reader cares about", () => {
    expect(relativeTime(ago(10_000), NOW)).toBe("Just now");
    expect(relativeTime(ago(7 * MIN), NOW)).toBe("7m ago");
    expect(relativeTime(ago(3 * HOUR), NOW)).toBe("3h ago");
    expect(relativeTime(ago(30 * HOUR), NOW)).toBe("Yesterday");
    expect(relativeTime(ago(4 * DAY), NOW)).toBe("4d ago");
  });

  it("falls back to a date past a week, where 'Nd ago' stops meaning anything", () => {
    const old = relativeTime("2026-11-12T09:00:00Z", NOW);
    expect(old).not.toBeNull();
    expect(old).not.toMatch(/ago|Yesterday|Just now/);
    expect(old).toContain("12");
  });

  it("says nothing rather than guessing", () => {
    expect(relativeTime(undefined, NOW)).toBeNull();
    expect(relativeTime(null, NOW)).toBeNull();
    expect(relativeTime("", NOW)).toBeNull();
    expect(relativeTime("not a date", NOW)).toBeNull();
  });

  it("reads a few minutes ahead as clock skew, not as the future", () => {
    // RLS only ever returns announcements that are live right now, so a
    // `starts_at` ahead of the browser means the two clocks disagree. "in 3
    // minutes" would be the only wrong thing on the row.
    expect(relativeTime(new Date(NOW + 2 * MIN).toISOString(), NOW)).toBe("Just now");
    // Further out than the tolerance is not skew, and we refuse to date it.
    expect(relativeTime(new Date(NOW + 2 * HOUR).toISOString(), NOW)).toBeNull();
  });
});

describe("notificationFeed stamps kind and time", () => {
  it("marks an admin announcement and carries its start time", () => {
    const [row] = notificationFeed({ notice: ANNOUNCEMENT }).items;
    expect(row.kind).toBe("announcement");
    expect(row.at).toBe(ANNOUNCEMENT.at);
  });

  it("leaves a notice written in code undated", () => {
    // There is no date on "the release that shipped this array", so the row
    // renders with no time rather than with a made-up one.
    const [row] = notificationFeed({ notice: PRODUCT_NOTICES[0] }).items;
    expect(row.kind).toBe("announcement");
    expect(row.at).toBeUndefined();
    expect(relativeTime(row.at, NOW)).toBeNull();
  });

  it("dates an inbox ask by when it arrived", () => {
    const created = ago(40 * MIN);
    const [row] = notificationFeed({
      notice: null,
      inboxCompany: "Acme",
      inboxRows: [{
        id: "r1", candidateName: "Alex Kim", role: "Analyst", status: "requested",
        source: "request", createdAt: created,
      } as never],
    }).items;
    expect(row.kind).toBe("referral");
    expect(row.at).toBe(created);
  });

  it("dates a NUDGE by the nudge, not by the original ask", () => {
    // The nudge is the news. Dating the row by createdAt would say "3d ago"
    // about something that happened a minute ago.
    const created = ago(3 * DAY);
    const nudged = ago(2 * MIN);
    const [row] = notificationFeed({
      notice: null,
      inboxLastSeenAt: ago(DAY),
      inboxRows: [{
        id: "r1", candidateName: "Alex Kim", role: "Analyst", status: "requested",
        source: "request", createdAt: created, lastNudgedAt: nudged,
      } as never],
    }).items;
    expect(row.title).toBe("Referral nudge");
    expect(row.at).toBe(nudged);
  });

  it("dates an outcome by its update, falling back to creation", () => {
    const updated = ago(5 * MIN);
    const rows = notificationFeed({
      notice: null,
      outcomeRows: [
        { id: "o1", status: "referred", role: "Backend", referrerName: "Priya", referrerCompany: "Globex", createdAt: ago(DAY), updatedAt: updated },
        { id: "o2", status: "declined", role: "Data", referrerName: "Sam", referrerCompany: "Initech", createdAt: ago(2 * DAY) },
      ],
    }).items;
    expect(rows[0].kind).toBe("referral");
    expect(rows[0].at).toBe(updated);
    expect(rows[1].at).toBe(ago(2 * DAY));
  });

  it("leaves the rewards row undated, because it stands for N awards", () => {
    const rows = notificationFeed({ notice: null, rewardUnread: 4, rewardDays: 40 }).items;
    expect(rows).toHaveLength(1);
    expect(rows[0].kind).toBe("referral");
    expect(rows[0].at).toBeUndefined();
  });

  it("gives every row a kind, so the renderer never has to guess", () => {
    const feed = notificationFeed({
      notice: ANNOUNCEMENT,
      inboxCompany: "Acme",
      inboxRows: [{ id: "r1", candidateName: "Alex", role: "Analyst", status: "requested", source: "request", createdAt: ago(MIN) } as never],
      outcomeRows: [{ id: "o1", status: "referred", role: "Backend", referrerName: "Priya", referrerCompany: "Globex", createdAt: ago(MIN) }],
      rewardUnread: 1,
      rewardDays: 10,
    });
    expect(feed.items).toHaveLength(4);
    for (const row of feed.items) {
      expect(["announcement", "referral"]).toContain(row.kind);
    }
  });
});

describe("announcementToNotice carries starts_at", () => {
  const ROW = {
    id: "0da86e02",
    title: "Daily job alerts",
    body: "Up to 20 matched jobs in one email a day.",
    href: "/?view=jobs",
    cta: "Turn it on",
  };

  it("maps starts_at onto at", () => {
    const notice = announcementToNotice({ ...ROW, starts_at: "2026-11-27T15:25:00Z" });
    expect(notice?.at).toBe("2026-11-27T15:25:00Z");
  });

  it("leaves at undefined rather than validating a time into existence", () => {
    // A row with no usable start simply renders with no time. It must NOT be
    // rejected: the announcement itself is still valid and still belongs in
    // the bell, and dropping it over a missing timestamp would hide a live
    // announcement over cosmetics.
    //
    // ⚠️ EACH CASE ASSERTS THE NOTICE SURVIVED FIRST. `announcementToNotice`
    // returns `ProductNotice | null`, so reaching for `?.at` would read
    // undefined off a DROPPED row and pass for the opposite reason — the
    // regression this test exists to catch, wearing a green tick.
    for (const starts_at of [undefined, 1764255900000, "   ", null]) {
      const notice = announcementToNotice({ ...ROW, starts_at });
      expect(notice).not.toBeNull();
      expect(notice!.id).toBe("announcement:0da86e02");
      expect(notice!.at).toBeUndefined();
    }
  });
});
