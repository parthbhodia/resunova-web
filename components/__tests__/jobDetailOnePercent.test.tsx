/**
 * The job pane shows ONE percentage.
 *
 * It printed the weighted job match in the ring and, under the requirement
 * chips, the raw count as a second percentage ("You're 30% there" under a
 * different number). Both honest, together a contradiction about one job.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { JobDetail as JobDetailData } from "@/lib/jobsApi";

const fetchJobDetail = vi.hoisted(() => vi.fn());
const boost = vi.hoisted(() => ({ mounts: 0, lastProps: null as null | { open: boolean; onClose: () => void } }));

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
// Optimize is its own component; here it only matters when it is (re)mounted.
vi.mock("@/components/BoostPanel", () => {
  function BoostPanelStub(props: { open: boolean; onClose: () => void }) {
    boost.lastProps = props;
    useEffect(() => {
      boost.mounts += 1;
    }, []);
    return null;
  }
  return { default: BoostPanelStub };
});

import JobDetail from "@/components/JobDetail";

const ID = "3f2b1c9e-8a47-4d1e-9c55-0a1b2c3d4e5f";
function job(over: Partial<JobDetailData>): JobDetailData {
  return {
    id: ID, title: "Backend Engineer", company: "Stripe", companySlug: "stripe", companyDomain: "stripe.com",
    source: "greenhouse", url: "https://stripe.com/jobs/1", location: "New York, NY",
    salaryMin: null, salaryMax: null, salaryCurrency: null, salaryPeriod: null, salarySource: null,
    workModel: "hybrid", seniority: "senior", visaSponsorship: null, h1bSponsor: null, h1bCertifiedCount: null,
    h1bMedianWage: null, applicantCount: null, postedAt: "2026-11-20T00:00:00Z", isActive: true,
    jdText: "Build payment systems.", resumeAnalysisId: "scan-old", resumeSections: [], resumeText: "",
    structuredResume: null, matched: [], missing: [], injectableKeywords: [], matchScore: 30,
    matchedCount: 3, totalRequirements: 10,
    ...over,
  };
}

afterEach(cleanup);

describe("job pane match", () => {
  it("states the weighted match once and the count without a second percentage", async () => {
    fetchJobDetail.mockResolvedValueOnce(job({
      matchScore: 72, matchedCount: 9, totalRequirements: 20,
      matched: Array.from({ length: 9 }, (_, i) => ({ canonical: `Have ${i}` })) as JobDetailData["matched"],
      missing: Array.from({ length: 11 }, (_, i) => ({ canonical: `Need ${i}` })) as JobDetailData["missing"],
    }));
    const { container } = render(<JobDetail jobId={ID} />);
    await screen.findByText(/matches 9 of 20 extracted requirements/);
    const text = container.textContent ?? "";
    const percents = new Set(text.match(/\d+%/g) ?? []);
    expect([...percents]).toEqual(["72%"]);
    expect(text).toContain("11 still missing");
    expect(text).toMatch(/leaves duties out/);
  });
});
