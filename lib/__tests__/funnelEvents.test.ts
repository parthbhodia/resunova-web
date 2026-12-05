import { beforeEach, describe, expect, it, vi } from "vitest";

/* lib/funnelEvents.ts copies account, screen and scan events into
 * client_events for accounts in their first two weeks, so a new account that
 * signs up and leaves without scanning still leaves a trail. */

const inserts: Array<{ event: string; props: Record<string, unknown> }> = [];
let sessionUser: { id: string; created_at: string } | null = null;
let insertError: unknown = null;

vi.mock("@/lib/supabase", () => ({
  getSupabaseClient: () => ({
    auth: { getSession: async () => ({ data: { session: sessionUser ? { user: sessionUser } : null } }) },
    from: (table: string) => ({
      insert: async (row: { event: string; props: Record<string, unknown> }) => {
        if (table !== "client_events") throw new Error(`unexpected table ${table}`);
        if (insertError) return { error: insertError };
        inserts.push(row);
        return { error: null };
      },
    }),
  }),
}));

const NOW = Date.parse("2026-12-05T12:00:00Z");
const DAY = 86_400_000;

beforeEach(() => {
  inserts.length = 0;
  insertError = null;
  sessionStorage.clear();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  sessionUser = { id: "u1", created_at: new Date(NOW - 2 * DAY).toISOString() };
});

describe("inFunnelWindow", () => {
  it("is true inside the first 14 days and false after", async () => {
    const { inFunnelWindow } = await import("@/lib/funnelEvents");
    expect(inFunnelWindow(new Date(NOW - 13 * DAY).toISOString(), NOW)).toBe(true);
    expect(inFunnelWindow(new Date(NOW - 14 * DAY).toISOString(), NOW)).toBe(false);
  });

  it("is false with no date, a bad date, or a date in the future", async () => {
    const { inFunnelWindow } = await import("@/lib/funnelEvents");
    expect(inFunnelWindow(null, NOW)).toBe(false);
    expect(inFunnelWindow("not a date", NOW)).toBe(false);
    expect(inFunnelWindow(new Date(NOW + DAY).toISOString(), NOW)).toBe(false);
  });
});

describe("mirrorFunnelEvent", () => {
  it("writes a scan failure for a new account, with its reason and the page", async () => {
    const { mirrorFunnelEvent } = await import("@/lib/funnelEvents");
    await expect(
      mirrorFunnelEvent("scan_blocked", { reason: "network", status: undefined }, NOW),
    ).resolves.toBe(true);
    expect(inserts).toHaveLength(1);
    expect(inserts[0].event).toBe("scan_blocked");
    expect(inserts[0].props.reason).toBe("network");
    expect(inserts[0].props).not.toHaveProperty("status");
    expect(typeof inserts[0].props.path).toBe("string");
  });

  it("writes nothing for an account older than the window", async () => {
    sessionUser = { id: "u1", created_at: new Date(NOW - 30 * DAY).toISOString() };
    const { mirrorFunnelEvent } = await import("@/lib/funnelEvents");
    await expect(mirrorFunnelEvent("scan_started", {}, NOW)).resolves.toBe(false);
    expect(inserts).toHaveLength(0);
  });

  it("writes nothing when signed out", async () => {
    sessionUser = null;
    const { mirrorFunnelEvent } = await import("@/lib/funnelEvents");
    await expect(mirrorFunnelEvent("sign_up", { method: "google" }, NOW)).resolves.toBe(false);
    expect(inserts).toHaveLength(0);
  });

  it("writes nothing for an event that is not on the list", async () => {
    const { mirrorFunnelEvent } = await import("@/lib/funnelEvents");
    await expect(mirrorFunnelEvent("blog_prompt_shown", { post: "x" }, NOW)).resolves.toBe(false);
    await expect(mirrorFunnelEvent("apply_click", { place: "feed" }, NOW)).resolves.toBe(false);
    expect(inserts).toHaveLength(0);
  });

  it("writes each screen once per tab", async () => {
    const { mirrorFunnelEvent } = await import("@/lib/funnelEvents");
    await mirrorFunnelEvent("app_view", { view: "jobs" }, NOW);
    await mirrorFunnelEvent("app_view", { view: "jobs" }, NOW);
    await mirrorFunnelEvent("app_view", { view: "analyze" }, NOW);
    expect(inserts.map((r) => r.props.view)).toEqual(["jobs", "analyze"]);
  });

  it("cuts a long message to 200 characters", async () => {
    const { mirrorFunnelEvent } = await import("@/lib/funnelEvents");
    await mirrorFunnelEvent("scan_blocked", { reason: "error", message: "x".repeat(500) }, NOW);
    expect(String(inserts[0].props.message)).toHaveLength(200);
  });

  it("never throws when the write fails", async () => {
    insertError = { message: "rls" };
    const { mirrorFunnelEvent } = await import("@/lib/funnelEvents");
    await expect(mirrorFunnelEvent("scan_started", {}, NOW)).resolves.toBe(false);
  });

  it("does nothing on a build with no Supabase", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    const { mirrorFunnelEvent } = await import("@/lib/funnelEvents");
    await expect(mirrorFunnelEvent("scan_started", {}, NOW)).resolves.toBe(false);
    expect(inserts).toHaveLength(0);
  });
});

describe("trackEvent", () => {
  it("copies an event even when GA is not loaded (an ad blocker)", async () => {
    delete (window as unknown as { gtag?: unknown }).gtag;
    // trackEvent uses the real clock, so the account is dated from it.
    sessionUser = { id: "u1", created_at: new Date(Date.now() - DAY).toISOString() };
    const { trackEvent } = await import("@/lib/analytics");
    trackEvent("scan_started", { place: "jobs_feed" });
    await vi.waitFor(() => expect(inserts).toHaveLength(1));
    expect(inserts[0]).toMatchObject({ event: "scan_started", props: { place: "jobs_feed" } });
  });
});

describe("where scans are reported", () => {
  it("the jobs feed upload reports start, refusal and completion", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("components/JobsFeed.tsx", "utf8");
    const upload = src.slice(src.indexOf("async function analyzeResumeUpload"), src.indexOf("export function getCachedFeedJobs"));
    expect(upload).toContain('trackEvent("scan_started", { place: "jobs_feed" })');
    expect(upload.match(/trackEvent\("scan_blocked"/g)).toHaveLength(2);
    expect(upload).toContain('trackEvent("scan_completed", { place: "jobs_feed" })');
  });

  it("the Analyze screen reports a request that never got an answer", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("components/AnalyzeResume.tsx", "utf8");
    expect(src).toContain('reason: "network"');
  });
});
