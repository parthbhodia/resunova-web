import { describe, expect, it, vi, beforeEach } from "vitest";
import { act, render, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  load: vi.fn(),
  desks: vi.fn(),
  follows: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/supabase", () => ({
  getSupabaseClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: { user: { id: "u1" } } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
    },
    channel: () => {
      const api = { on: () => api, subscribe: () => api };
      return api;
    },
    removeChannel: vi.fn(),
  }),
}));
vi.mock("@/lib/announcements", () => ({ fetchLiveAnnouncements: async () => [] }));
vi.mock("@/lib/companyReferrers", async (orig) => ({
  ...(await orig<typeof import("@/lib/companyReferrers")>()),
  fetchMyReferrerProfile: async () => null,
  fetchMyReferralRequests: async () => [],
  fetchMySentReferralRequests: async () => [],
}));
vi.mock("@/lib/referralRewards", async (orig) => ({
  ...(await orig<typeof import("@/lib/referralRewards")>()),
  fetchMyReferralRewards: async () => ({ ok: true, data: [] }),
}));
vi.mock("@/lib/deskAlerts", async (orig) => ({
  ...(await orig<typeof import("@/lib/deskAlerts")>()),
  fetchNewOpenDesks: mocks.desks,
  fetchMyDeskFollows: mocks.follows,
}));
vi.mock("@/lib/productNotices", async (orig) => ({
  ...(await orig<typeof import("@/lib/productNotices")>()),
  loadNoticeState: mocks.load,
  readLastSeenSentReferralAt: () => "2026-01-01T00:00:00Z",
}));

import { ProductNoticesHost } from "@/components/ProductNoticesHost";
import { PRODUCT_NOTICES, subscribeNotificationFeed, type NotificationFeed } from "@/lib/productNotices";

const desk = {
  id: "d1",
  company: "Stripe",
  companySlug: "stripe",
  displayName: "Priya",
  title: "",
  slug: "priya-stripe",
  createdAt: new Date(Date.now() - 3_600_000).toISOString(),
};

let feed: NotificationFeed = { count: 0, items: [] };

beforeEach(() => {
  mocks.load.mockReset().mockResolvedValue({ dismissedIds: PRODUCT_NOTICES.map((n) => n.id), lastSeenReferralAt: null });
  mocks.desks.mockReset().mockResolvedValue([desk]);
  mocks.follows.mockReset().mockResolvedValue([{ companySlug: "stripe", company: "Stripe", notifiedAt: null, notifiedReferrerSlug: null }]);
  subscribeNotificationFeed((next) => {
    feed = next;
  });
});

describe("desk rows on the bell", () => {
  it("reads the signed-in reader's desks and follows once and puts the row on the bell", async () => {
    render(<ProductNoticesHost />);
    await waitFor(() => expect(feed.items.map((i) => i.title)).toContain("Someone at Stripe can refer you now"));
    expect(mocks.desks).toHaveBeenCalledWith("u1");
    expect(feed.count).toBe(1);
  });

  it("leaves out a row the reader already dismissed", async () => {
    mocks.load.mockResolvedValue({ dismissedIds: [...PRODUCT_NOTICES.map((n) => n.id), "desk:d1"], lastSeenReferralAt: null });
    render(<ProductNoticesHost />);
    await waitFor(() => expect(mocks.follows).toHaveBeenCalled());
    await act(async () => {});
    expect(feed.items.some((i) => i.id === "desk:d1")).toBe(false);
  });

  it("drops the row when the bell dismisses it", async () => {
    render(<ProductNoticesHost />);
    await waitFor(() => expect(feed.count).toBe(1));
    act(() => {
      window.dispatchEvent(new CustomEvent("rn:dismiss-notice", { detail: "desk:d1" }));
    });
    await waitFor(() => expect(feed.count).toBe(0));
  });
});
