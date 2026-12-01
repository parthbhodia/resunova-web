import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  session: { user: { id: "u1" } } as { user: { id: string } } | null,
  insertError: null as { code?: string; message?: string } | null,
  inserted: [] as Array<Record<string, unknown>>,
  selectResult: { data: [] as unknown, error: null as unknown },
  filters: [] as Array<[string, ...unknown[]]>,
  throwOnFrom: false,
}));

vi.mock("@/lib/supabase", () => ({
  getSupabaseClient: () => ({
    auth: { getSession: async () => ({ data: { session: db.session } }) },
    from: (table: string) => {
      if (db.throwOnFrom) throw new Error("no client");
      const chain: Record<string, unknown> = {};
      const record = (name: string) => (...args: unknown[]) => {
        db.filters.push([name, ...args]);
        return chain;
      };
      for (const name of ["select", "eq", "neq", "gte", "order", "limit"]) chain[name] = record(name);
      chain.then = (resolve: (v: unknown) => unknown) => resolve(db.selectResult);
      chain.insert = async (row: Record<string, unknown>) => {
        db.inserted.push({ table, ...row });
        return { error: db.insertError };
      };
      return chain;
    },
  }),
}));

import {
  DESK_ALERT_MAX_ROWS,
  DESK_ALERT_PREFIX,
  deskAlertItems,
  deskMatchesFollow,
  fetchMyDeskFollows,
  fetchNewOpenDesks,
  followCompany,
  followOutcomeMessage,
  type DeskFollow,
  type NewDesk,
} from "@/lib/deskAlerts";
import { REFERRAL_ITEM_PREFIX, notificationFeed } from "@/lib/productNotices";

const NOW = Date.parse("2026-12-01T12:00:00Z");
const daysAgo = (d: number) => new Date(NOW - d * 86_400_000).toISOString();

function desk(partial: Partial<NewDesk> = {}): NewDesk {
  return {
    id: "d1",
    company: "Stripe, Inc.",
    companySlug: "stripe-inc",
    displayName: "Priya Raman",
    title: "Staff Engineer",
    slug: "priya-raman-stripe",
    createdAt: daysAgo(1),
    ...partial,
  };
}

function follow(partial: Partial<DeskFollow> = {}): DeskFollow {
  return { companySlug: "stripe", company: "Stripe", notifiedAt: null, notifiedReferrerSlug: null, ...partial };
}

beforeEach(() => {
  db.session = { user: { id: "u1" } };
  db.insertError = null;
  db.inserted = [];
  db.selectResult = { data: [], error: null };
  db.filters = [];
  db.throwOnFrom = false;
});

describe("the follow rule, which must match migration 075's trigger", () => {
  it.each([
    ["stripe", "stripe", true],
    ["stripe-inc", "stripe", true],
    ["stripes", "stripe", false],
    ["stripe", "stripe-inc", false],
    ["acme-stripe", "stripe", false],
    ["", "stripe", false],
    ["stripe", "", false],
  ])("desk %s answers a follow of %s: %s", (deskSlug, followSlug, expected) => {
    expect(deskMatchesFollow(deskSlug, followSlug)).toBe(expected);
  });
});

describe("bell rows for desks that opened", () => {
  it("names a followed company as news for you, and any other as a new desk", () => {
    const rows = deskAlertItems({
      desks: [desk(), desk({ id: "d2", company: "Acme", companySlug: "acme", slug: "a", createdAt: daysAgo(2) })],
      follows: [follow()],
      dismissedIds: [],
      now: NOW,
    });
    expect(rows.map((r) => r.title)).toEqual([
      "Someone at Stripe, Inc. can refer you now",
      "New referral desk at Acme",
    ]);
    expect(rows[0]).toMatchObject({
      id: `${DESK_ALERT_PREFIX}d1`,
      kind: "referral",
      body: "Priya Raman, Staff Engineer opened a referral desk.",
      href: "/refer/?s=priya-raman-stripe",
    });
  });

  it("is not on the referral prefix, so opening the bell dismisses it for good", () => {
    const [row] = deskAlertItems({ desks: [desk()], follows: [], dismissedIds: [], now: NOW });
    expect(row.id.startsWith(REFERRAL_ITEM_PREFIX)).toBe(false);
  });

  it("drops a dismissed row, an old desk and one with no company", () => {
    const rows = deskAlertItems({
      desks: [
        desk({ id: "gone" }),
        desk({ id: "old", createdAt: daysAgo(15) }),
        desk({ id: "blank", company: "  " }),
        desk({ id: "keep" }),
      ],
      follows: [],
      dismissedIds: [`${DESK_ALERT_PREFIX}gone`],
      now: NOW,
    });
    expect(rows.map((r) => r.id)).toEqual([`${DESK_ALERT_PREFIX}keep`]);
  });

  it("says something sensible when the desk has no name or title", () => {
    const [row] = deskAlertItems({ desks: [desk({ displayName: "", title: "" })], follows: [], dismissedIds: [], now: NOW });
    expect(row.body).toBe("A referral desk just opened.");
  });

  it("shows a follow answered by an older desk, once, from the follow itself", () => {
    const rows = deskAlertItems({
      desks: [],
      follows: [follow({ notifiedAt: daysAgo(1), notifiedReferrerSlug: "old-desk" })],
      dismissedIds: [],
      now: NOW,
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: `${DESK_ALERT_PREFIX}follow:stripe`,
      title: "Someone at Stripe can refer you now",
      href: "/refer/?s=old-desk",
    });
  });

  it("does not list a desk twice when it is new AND answered a follow", () => {
    const rows = deskAlertItems({
      desks: [desk()],
      follows: [follow({ notifiedAt: daysAgo(1), notifiedReferrerSlug: "priya-raman-stripe" })],
      dismissedIds: [],
      now: NOW,
    });
    expect(rows).toHaveLength(1);
  });

  it("leaves out a follow nobody has answered, and one answered weeks ago", () => {
    const rows = deskAlertItems({
      desks: [],
      follows: [follow(), follow({ companySlug: "acme", notifiedAt: daysAgo(30), notifiedReferrerSlug: "x" })],
      dismissedIds: [],
      now: NOW,
    });
    expect(rows).toEqual([]);
  });

  it("keeps the bell short and newest first", () => {
    const desks = Array.from({ length: 9 }, (_, i) => desk({ id: `d${i}`, slug: `s${i}`, createdAt: daysAgo(i + 0.5) }));
    const rows = deskAlertItems({ desks, follows: [], dismissedIds: [], now: NOW });
    expect(rows).toHaveLength(DESK_ALERT_MAX_ROWS);
    expect(rows[0].id).toBe(`${DESK_ALERT_PREFIX}d0`);
  });

  it("counts toward the bell's badge", () => {
    const deskItems = deskAlertItems({ desks: [desk()], follows: [], dismissedIds: [], now: NOW });
    const feed = notificationFeed({ notice: null, deskItems });
    expect(feed.count).toBe(1);
    expect(feed.items).toEqual(deskItems);
  });
});

describe("reading desks and follows", () => {
  it("asks only for open desks from the window, never the reader's own", async () => {
    db.selectResult = {
      data: [{ id: "d1", company: "Stripe", company_slug: "stripe", display_name: "P", title: "", slug: "p", created_at: daysAgo(1) }],
      error: null,
    };
    const rows = await fetchNewOpenDesks("u1", NOW);
    expect(rows).toEqual([{ id: "d1", company: "Stripe", companySlug: "stripe", displayName: "P", title: "", slug: "p", createdAt: daysAgo(1) }]);
    expect(db.filters).toContainEqual(["eq", "open_to_refer", true]);
    expect(db.filters).toContainEqual(["neq", "user_id", "u1"]);
    expect(db.filters).toContainEqual(["gte", "created_at", daysAgo(14)]);
  });

  it("reads an error, or a table that does not exist yet, as nothing", async () => {
    db.selectResult = { data: null, error: { code: "PGRST205" } };
    expect(await fetchNewOpenDesks("u1", NOW)).toEqual([]);
    expect(await fetchMyDeskFollows()).toEqual([]);
    db.throwOnFrom = true;
    expect(await fetchNewOpenDesks("u1", NOW)).toEqual([]);
    expect(await fetchMyDeskFollows()).toEqual([]);
  });
});

describe("following a company", () => {
  it("writes the slug the directory uses, and the name as typed", async () => {
    expect(await followCompany("  Stripe, Inc. ")).toBe("followed");
    expect(db.inserted).toEqual([{ table: "referral_desk_watches", company_slug: "stripe-inc", company: "Stripe, Inc." }]);
  });

  it("asks a signed-out reader to sign in and writes nothing", async () => {
    db.session = null;
    expect(await followCompany("Stripe")).toBe("sign_in");
    expect(db.inserted).toEqual([]);
  });

  it.each([
    [{ code: "23505" }, "already"],
    [{ code: "P0001" }, "limit"],
    [{ code: "PGRST205" }, "unavailable"],
    [{ code: "42P01" }, "unavailable"],
    [{ code: "42501" }, "error"],
  ])("reads %j as %s", async (error, expected) => {
    db.insertError = error;
    expect(await followCompany("Stripe")).toBe(expected);
  });

  it("refuses a name with no letters or digits without touching the database", async () => {
    expect(await followCompany("!!!")).toBe("invalid");
    expect(db.inserted).toEqual([]);
  });

  it("has words for every outcome except the one that opens sign-in", () => {
    expect(followOutcomeMessage("sign_in", "Stripe")).toBeNull();
    for (const outcome of ["followed", "already", "limit", "unavailable", "invalid", "error"] as const) {
      const text = followOutcomeMessage(outcome, "Stripe");
      expect(text, outcome).toBeTruthy();
      expect(text, outcome).not.toMatch(/—/);
    }
    expect(followOutcomeMessage("followed", "Stripe")).toContain("email you once");
  });
});
