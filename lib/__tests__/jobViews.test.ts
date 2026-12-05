import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
vi.mock("@/lib/supabase", () => ({ getSupabaseClient: () => ({ rpc }) }));

import { isLikelyBot, recordJobView, shouldRecordJobView } from "@/lib/jobViews";

const HUMAN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

describe("job page views", () => {
  beforeEach(() => {
    window.localStorage.clear();
    rpc.mockReset();
  });
  afterEach(() => vi.restoreAllMocks());

  it("skips crawlers and automated browsers", () => {
    expect(isLikelyBot({ userAgent: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", webdriver: false })).toBe(true);
    expect(isLikelyBot({ userAgent: "Mozilla/5.0 (compatible; bingbot/2.0)", webdriver: false })).toBe(true);
    expect(isLikelyBot({ userAgent: HUMAN, webdriver: true })).toBe(true);
    expect(isLikelyBot({ userAgent: HUMAN, webdriver: false })).toBe(false);
  });

  it("counts a browser once per job per day", () => {
    vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue(HUMAN);
    expect(shouldRecordJobView("job-a")).toBe(true);
    expect(shouldRecordJobView("job-a")).toBe(false);
    expect(shouldRecordJobView("job-b")).toBe(true);

    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 25 * 60 * 60 * 1000);
    expect(shouldRecordJobView("job-a")).toBe(true);
  });

  it("does not count a bot at all", () => {
    vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue("Googlebot/2.1");
    expect(shouldRecordJobView("job-a")).toBe(false);
  });

  it("sends the posting id and never throws, even when the call fails", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: null });
    await recordJobView("job-a");
    expect(rpc).toHaveBeenCalledWith("record_job_view", { p_posting_id: "job-a" });

    rpc.mockRejectedValueOnce(new Error("function record_job_view does not exist"));
    await expect(recordJobView("job-a")).resolves.toBeUndefined();
  });
});
