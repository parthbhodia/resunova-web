/**
 * The split-view "Close" must not sit under the notification bell.
 *
 * ⚠️ FIELD REPORT, WITH A SCREENSHOT: the button read "✕ Clo" because the bell
 * was parked on its right half. The detail column sits 20px from the viewport's
 * right edge, so Close spans roughly 22–92px in; the bell spans 17.5–61.5px.
 * About 39px of a ~70px control, covered.
 *
 * ⚠️ WHY NOTHING CAUGHT IT. The bell is `position: fixed`, so it reserves no
 * layout space and no ancestor knows it is there. A page is free to put a
 * control in that corner and the build is perfectly happy; the two only ever
 * meet on a screen. That is also why this is pinned on the INLINE style rather
 * than on geometry — jsdom does no layout, so a width or a bounding box here
 * would be zero either way and could never tell the two states apart.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { JobDetail as JobDetailData } from "@/lib/jobsApi";

const fetchJobDetail = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("@/components/SignInDialog", () => ({ useSignInDialog: () => ({ openSignIn: vi.fn() }) }));
vi.mock("@/lib/apiClient", () => ({ apiFetch: vi.fn(async () => new Response("{}", { status: 200 })) }));
vi.mock("@/lib/supabase", () => ({
  fetchJobPrepStatuses: vi.fn(async () => ({})),
  getSupabaseClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: { user: { id: "u1" } } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    },
  }),
}));
vi.mock("@/lib/jobsApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/jobsApi")>()),
  fetchJobDetail: (id: string, opts?: { force?: boolean }) => fetchJobDetail(id, opts),
  peekJobDetail: () => null,
  trackJobEvent: vi.fn(),
}));
vi.mock("@/components/BoostPanel", () => {
  function BoostPanelStub(props: { open: boolean; onClose: () => void }) {
    useEffect(() => {}, []);
    void props;
    return null;
  }
  return { default: BoostPanelStub };
});

import JobDetail from "@/components/JobDetail";
import { NOTIFICATION_BELL_SAFE_PX } from "@/components/NotificationBell";

const ID = "3f2b1c9e-8a47-4d1e-9c55-0a1b2c3d4e5f";

const JOB: JobDetailData = {
  id: ID, title: "Backend Engineer", company: "Stripe", companySlug: "stripe", companyDomain: "stripe.com",
  source: "greenhouse", url: "https://stripe.com/jobs/1", location: "New York, NY",
  salaryMin: null, salaryMax: null, salaryCurrency: null, salaryPeriod: null, salarySource: null,
  workModel: "hybrid", seniority: "senior", visaSponsorship: null, h1bSponsor: null, h1bCertifiedCount: null,
  h1bMedianWage: null, applicantCount: null, postedAt: "2026-11-20T00:00:00Z", isActive: true,
  jdText: "Build payment systems.", resumeAnalysisId: "scan", resumeSections: [], resumeText: "",
  structuredResume: null, matched: [], missing: [], injectableKeywords: [], matchScore: 30,
  matchedCount: 3, totalRequirements: 10,
} as JobDetailData;

afterEach(cleanup);

describe("the split-view Close clears the notification bell", () => {
  it("reserves the bell's footprint on the row that holds it", async () => {
    fetchJobDetail.mockResolvedValue(JOB);
    render(<JobDetail jobId={ID} embedded />);
    const close = await screen.findByLabelText("Close job detail");
    const row = close.parentElement!;
    expect(row.style.paddingRight).toBe(`${NOTIFICATION_BELL_SAFE_PX}px`);
    // Still where a close control belongs. Clearing the bell by moving it to
    // the left of the pane would fix the overlap and break the convention.
    expect(row.style.justifyContent).toBe("flex-end");
  });

  it("reserves enough for the bell as it is actually sized", () => {
    // 17.5px offset (`right-5` against this app's 14px root) + the 44px button.
    // ⚠️ Asserted as a floor, not as equality: the point is that the reserved
    // strip COVERS the bell, and pinning the exact number would turn a safe
    // increase into a failing test.
    expect(NOTIFICATION_BELL_SAFE_PX).toBeGreaterThanOrEqual(17.5 + 44);
  });

  it("does not pad the standalone pane, which has no bell over it", async () => {
    // Standalone renders a back breadcrumb at the LEFT, nowhere near the bell.
    // Reserving there would be a gap with nothing in it.
    fetchJobDetail.mockResolvedValue(JOB);
    render(<JobDetail jobId={ID} />);
    expect(await screen.findByText("‹ Back to Jobs")).toBeInTheDocument();
    expect(screen.queryByLabelText("Close job detail")).not.toBeInTheDocument();
  });
});
