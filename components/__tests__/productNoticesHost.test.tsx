import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const { mockLoad, mockDismiss, mockToasted, mockFetchProfile, mockFetchRequests, mockPush, mockAnnouncements } = vi.hoisted(() => ({
  mockAnnouncements: vi.fn(),
  mockLoad: vi.fn(),
  mockDismiss: vi.fn(),
  mockToasted: vi.fn(),
  mockFetchProfile: vi.fn(),
  mockFetchRequests: vi.fn(),
  mockPush: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

vi.mock("@/lib/supabase", () => ({
  getSupabaseClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: { user: { id: "u1" } } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
    },
    channel: () => {
      const api = {
        on: () => api,
        subscribe: () => api,
      };
      return api;
    },
    removeChannel: vi.fn(),
  }),
}));

vi.mock("@/lib/announcements", () => ({ fetchLiveAnnouncements: mockAnnouncements }));

vi.mock("@/lib/companyReferrers", () => ({
  fetchMyReferrerProfile: mockFetchProfile,
  fetchMyReferralRequests: mockFetchRequests,
  fetchMySentReferralRequests: () => Promise.resolve([]),
}));

vi.mock("@/lib/productNotices", async (orig) => {
  const actual = await orig<typeof import("@/lib/productNotices")>();
  return {
    ...actual,
    loadNoticeState: mockLoad,
    persistDismissedNotice: mockDismiss,
    rememberToastedNotice: mockToasted,
    persistLastSeenReferral: vi.fn(),
    readLastSeenReferralAt: () => null,
    readToastedReferralIds: () => [],
    rememberToastedReferralIds: vi.fn(),
  };
});

import { ProductNoticesHost } from "@/components/ProductNoticesHost";

const referrer = {
  id: "r1",
  userId: "u1",
  displayName: "Parth Bhodia",
  company: "Acme",
  companySlug: "acme",
  title: "Software Engineer",
  linkedin: null,
  slug: "parth-at-acme",
  bio: null,
  companyLocation: "San Francisco, CA",
  companyWebsite: "https://example.com",
  openToRefer: true,
  createdAt: "",
  updatedAt: "",
};

beforeEach(() => {
  mockLoad.mockReset();
  mockDismiss.mockReset();
  mockToasted.mockReset();
  mockFetchProfile.mockReset();
  mockFetchRequests.mockReset();
  mockPush.mockReset();
  mockAnnouncements.mockReset();
  mockAnnouncements.mockResolvedValue([]);
  mockLoad.mockResolvedValue({ dismissedIds: [], lastSeenReferralAt: null });
  mockFetchProfile.mockResolvedValue(referrer);
  mockFetchRequests.mockResolvedValue([
    {
      id: "q1",
      referrerId: "r1",
      candidateName: "Alex Kim",
      candidateEmail: "alex@example.com",
      candidateUserId: null,
      candidateLinkedin: null,
      resumePdfPath: null,
      candidatePhone: null,
      candidateYearsExperience: null,
      candidateHeadline: null,
      role: "Backend Engineer",
      notes: null,
      source: "request",
      status: "requested",
      createdAt: "2026-10-12T15:00:00Z",
    },
  ]);
});

describe("ProductNoticesHost", () => {
  it("shows an announcement from the dashboard ahead of the code notice, and dismisses it under its own id", async () => {
    mockAnnouncements.mockResolvedValue([{ id: "announcement:a1", title: "Daily job alerts", body: "Up to 20 new jobs.", href: "/?view=jobs", cta: "Turn it on" }]);
    render(<ProductNoticesHost />);
    expect(await screen.findByText("Daily job alerts")).toBeInTheDocument();
    expect(screen.queryByText("Refer candidates at your company")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Turn it on" }));
    expect(mockDismiss).toHaveBeenCalledWith("announcement:a1");
    expect(mockPush).toHaveBeenCalledWith("/?view=jobs");
  });

  it("shows the feature card and a referral toast", async () => {
    render(<ProductNoticesHost />);
    expect(await screen.findByText("Refer candidates at your company")).toBeInTheDocument();
    expect(await screen.findByText("Alex Kim asked you for a referral at Acme.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Open inbox" }));
    expect(mockPush).toHaveBeenCalledWith("/profile?tab=referrals");
  });

  it("CLOSING the toast stops it interrupting but leaves it in the bell", async () => {
    // ⚠️ This test used to assert the opposite, and in doing so it pinned a
    // real defect: closing the toast called persistDismissedNotice, the same
    // function the bell's own dismiss calls, so shutting an interruption
    // silently emptied the inbox. An admin posted an announcement, closed its
    // toast, and the bell was blank from then on.
    render(<ProductNoticesHost />);
    await screen.findByText("Refer candidates at your company");
    const dismissButtons = screen.getAllByRole("button", { name: "Dismiss" });
    await userEvent.click(dismissButtons[dismissButtons.length - 1]);
    expect(mockToasted).toHaveBeenCalledWith("company-referrals-2026-10");
    expect(mockDismiss).not.toHaveBeenCalled();
    expect(screen.queryByText("Refer candidates at your company")).not.toBeInTheDocument();
  });

  it("skips the feature card after it has been dismissed", async () => {
    mockLoad.mockResolvedValue({
      dismissedIds: ["company-referrals-2026-10"],
      lastSeenReferralAt: null,
    });
    mockFetchRequests.mockResolvedValue([]);
    render(<ProductNoticesHost />);
    await vi.waitFor(() => expect(mockFetchRequests).toHaveBeenCalled());
    expect(screen.queryByText("Refer candidates at your company")).not.toBeInTheDocument();
  });
});
