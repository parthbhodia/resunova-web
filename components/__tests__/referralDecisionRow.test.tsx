/**
 * The decision control on a referral request.
 *
 * ⚠️ THIS FILE EXISTS BECAUSE NOTHING COULD SEE THE OLD ONE. The control used
 * to be a bare `<select>`; deleting it outright left the whole suite green,
 * so the one control the referrer desk exists for had no coverage at all.
 *
 * The invariant most likely to be broken later is NOT "a Refer button
 * renders" but "every transition the select allowed is still reachable". A
 * select offers any status from any status, so a referrer who mis-clicked
 * could correct it; buttons that only move forward would lose that quietly,
 * and no screenshot would show it missing.
 */
import type { ReactNode } from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const {
  mockFetchMyReferrerProfile,
  mockFetchMyReferralRequests,
  mockFetchMySentReferralRequests,
  mockUpdateStatus,
} = vi.hoisted(() => ({
  mockFetchMyReferrerProfile: vi.fn(),
  mockFetchMyReferralRequests: vi.fn(),
  mockFetchMySentReferralRequests: vi.fn(),
  mockUpdateStatus: vi.fn(),
}));

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

vi.mock("@/lib/productNotices", () => ({
  setReferralInboxOpen: vi.fn(),
  persistLastSeenReferral: vi.fn().mockResolvedValue(undefined),
  persistLastSeenSentReferral: vi.fn().mockResolvedValue(undefined),
  onReferralInboxRefresh: () => () => {},
  onSentReferralRefresh: () => () => {},
  markRewardIdsSeen: vi.fn(),
  rewardNotificationId: (entry: { id: string; kind: string; status: string }) =>
    `${entry.id}:${entry.kind}:${entry.status}`,
}));

vi.mock("@/lib/companyReferrers", async (orig) => ({
  ...(await orig<typeof import("@/lib/companyReferrers")>()),
  fetchMyReferrerProfile: mockFetchMyReferrerProfile,
  fetchMyReferralRequests: mockFetchMyReferralRequests,
  upsertMyReferrerProfile: vi.fn().mockResolvedValue(null),
  createReferralRequest: vi.fn(),
  updateReferralRequestStatus: mockUpdateStatus,
  deleteReferralRequest: vi.fn().mockResolvedValue(true),
  fetchMySentReferralRequests: mockFetchMySentReferralRequests,
  nudgeReferralRequest: vi.fn(),
}));

import { CompanyReferrerPanel } from "@/components/profile/CompanyReferrerPanel";
import type { ReferralRequestStatus } from "@/lib/companyReferrers";

const PROFILE = {
  id: "r1",
  userId: "u1",
  displayName: "Parth Bhodia",
  company: "Acme",
  companySlug: "acme",
  title: "Software Engineer",
  linkedin: null,
  slug: "parth-bhodia-at-acme-abcdef",
  bio: "Backend",
  companyLocation: "San Francisco, CA",
  companyWebsite: "https://example.com",
  openToRefer: true,
  referredCount: 0,
  createdAt: "",
  updatedAt: "",
};

function requestRow(status: ReferralRequestStatus) {
  return {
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
    status,
    createdAt: new Date().toISOString(),
  };
}

async function renderWith(status: ReferralRequestStatus) {
  mockFetchMyReferrerProfile.mockResolvedValue(PROFILE);
  mockFetchMyReferralRequests.mockResolvedValue([requestRow(status)]);
  render(<CompanyReferrerPanel displayName="Parth Bhodia" title="Software Engineer" linkedin="" />);
  expect(await screen.findByText("Alex Kim")).toBeInTheDocument();
}

beforeEach(() => {
  vi.clearAllMocks();
  mockFetchMySentReferralRequests.mockResolvedValue([]);
  mockUpdateStatus.mockResolvedValue(true);
});

describe("the referral decision control", () => {
  it("names the action in words instead of showing the current status", async () => {
    await renderWith("requested");
    // The field report was that people could not tell where to click to
    // approve. A verb is the fix, so assert the verb, not a container.
    expect(screen.getByRole("button", { name: "Refer Alex Kim" })).toBeInTheDocument();
    expect(screen.getByText("Your decision")).toBeInTheDocument();
    // The old control. If a select comes back, the card reads as status again.
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("refers the candidate on one click", async () => {
    await renderWith("requested");
    await userEvent.click(screen.getByRole("button", { name: "Refer Alex Kim" }));
    expect(mockUpdateStatus).toHaveBeenCalledWith("q1", "referred");
  });

  it("offers reviewing only while the request is still new", async () => {
    await renderWith("requested");
    expect(screen.getByRole("button", { name: "Mark Alex Kim as reviewing" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Mark Alex Kim as reviewing" }));
    expect(mockUpdateStatus).toHaveBeenCalledWith("q1", "reviewing");
  });

  it("states the outcome once settled rather than repeating the status badge", async () => {
    await renderWith("referred");
    expect(screen.getByText("You referred this candidate.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Refer Alex Kim" })).toBeNull();
  });

  it("KEEPS EVERY TRANSITION: a settled request can still be changed back", async () => {
    // The capability the select had for free. Buttons that only move forward
    // would strand a referrer who mis-clicked, and nothing visual would show
    // that the escape hatch had gone.
    await renderWith("referred");
    await userEvent.click(screen.getByRole("button", { name: "Change your decision on Alex Kim" }));
    await userEvent.click(screen.getByRole("button", { name: "Decline Alex Kim" }));
    expect(mockUpdateStatus).toHaveBeenCalledWith("q1", "declined");
  });

  it("gives the decision buttons a 44px hit area", async () => {
    await renderWith("requested");
    // The select measured 91x39. 44 is the floor this repo sets on MUI
    // Button/MenuItem; these are hand-rolled, so it is asserted here.
    const refer = screen.getByRole("button", { name: "Refer Alex Kim" });
    expect(refer).toHaveStyle({ minHeight: "44px" });
  });
});
