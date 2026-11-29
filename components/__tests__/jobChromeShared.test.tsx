/**
 * One posting, two surfaces, one set of chrome.
 *
 * A job renders in the in-app pane (`components/JobDetail.tsx`, a client
 * component) and on the public page (`app/(marketing)/jobs/[id]`, a server
 * component cached for an hour). The public page carried a hand-copied set of
 * styles under a comment claiming "same shapes as the in-app job pane", and the
 * copies had drifted with nobody deciding to: the heading style was written out
 * three times byte-identically, the padding of the same three cards had become
 * 24px, 26px and 22px, and the in-app apply buttons sized themselves by padding
 * alone and landed at about 39px against the public page's 44px floor.
 *
 * ⚠️ WHY THIS IS A COMPARISON AND NOT A CHECKLIST. Asserting each surface
 * against literal values would pass just as happily on two hand-written copies
 * that happen to agree today — which is the state this change replaced. The
 * load-bearing assertion is that the same control, rendered by each surface,
 * carries the SAME declarations: that fails the moment either one re-grows a
 * local copy, which is a one-line edit nothing else would notice.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { JobDetail as JobDetailData } from "@/lib/jobsApi";
import type { PublicJob } from "@/lib/publicJobs";

const ID = "3f2b1c9e-8a47-4d1e-9c55-0a1b2c3d4e5f";
const APPLY = "https://stripe.com/jobs/1";

// ── The public page's harness ───────────────────────────────────────────────
const fetchPublicJob = vi.fn();
vi.mock("@/lib/publicJobs", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/publicJobs")>()),
  fetchPublicJob: (id: string) => fetchPublicJob(id),
  fetchSimilarJobs: async () => null,
}));
// The related-jobs card has its own index and its own tests; it renders no job
// action, so here it is only in the way.
vi.mock("@/components/seo/SimilarJobsCards", () => ({
  default: () => null,
  loadSimilarPool: async () => [],
}));
vi.mock("@/hooks/useReaderSignedIn", () => ({ useReaderSignedIn: () => false }));

// ── The in-app pane's harness ──────────────────────────────────────────────
const fetchJobDetail = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("@/components/SignInDialog", () => ({ useSignInDialog: () => ({ openSignIn: vi.fn() }) }));
vi.mock("@/lib/apiClient", () => ({ apiFetch: vi.fn(async () => new Response("{}", { status: 200 })) }));
const prep: { ready: boolean } = { ready: false };
vi.mock("@/lib/supabase", () => ({
  fetchJobPrepStatuses: vi.fn(async (ids: string[]) =>
    prep.ready ? Object.fromEntries(ids.map((id) => [id, { sessionId: "s1", questionCount: 12 }])) : {},
  ),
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
import PublicJobPage from "@/app/(marketing)/jobs/[id]/page";

const publicJob = (): PublicJob => ({
  id: ID, title: "Backend Engineer", company: "Stripe", companySlug: "stripe", companyDomain: "stripe.com",
  location: "New York, NY", description: "Build payment systems.\n\nRequirements\n- Go\n- Postgres",
  url: APPLY, postedAt: "2026-11-20T00:00:00Z", workModel: "hybrid", seniority: "senior",
  employmentType: "full_time", industry: "Fintech", salaryMin: 180000, salaryMax: 240000,
  salaryCurrency: "USD", salaryPeriod: "year", salarySource: "company", totalRequirements: 20,
});

const inAppJob = (): JobDetailData => ({
  id: ID, title: "Backend Engineer", company: "Stripe", companySlug: "stripe", companyDomain: "stripe.com",
  source: "greenhouse", url: APPLY, location: "New York, NY",
  salaryMin: 180000, salaryMax: 240000, salaryCurrency: "USD", salaryPeriod: "year", salarySource: "company",
  workModel: "hybrid", seniority: "senior", visaSponsorship: null, h1bSponsor: null, h1bCertifiedCount: null,
  h1bMedianWage: null, applicantCount: null, postedAt: "2026-11-20T00:00:00Z", isActive: true,
  jdText: "Build payment systems.", resumeAnalysisId: "scan-1", resumeSections: [], resumeText: "",
  structuredResume: null, matched: [], missing: [], injectableKeywords: [], matchScore: 30,
  matchedCount: 3, totalRequirements: 10,
});

/** The declarations that make a job action look like one. */
const SHAPE = ["minHeight", "borderRadius", "background", "color", "border", "display", "alignItems", "fontSize", "fontWeight"] as const;
const shapeOf = (el: HTMLElement) =>
  Object.fromEntries(SHAPE.map((k) => [k, el.style[k]])) as Record<(typeof SHAPE)[number], string>;

/**
 * The controls built from the shared chrome, BY WHAT THEY SAY.
 *
 * ⚠️ This used to collect them by "has an inline min-height", which cannot see
 * the regression it exists for: a button that drops the shared base drops its
 * min-height too and quietly leaves the set, so the assertion passed over the
 * remaining ones. A mutation that did exactly that survived.
 *
 * ⚠️ The in-app list is the shorter one on purpose. "Optimize my résumé" and
 * its signed-out twin "Upload your résumé" are the amber résumé CTA, not a job
 * action, and exist only in the app — they sit at about 43px with a hardcoded
 * `#fff` label on `#c4793a`. Both are real and neither is this change; pulling
 * them onto the shared base would restyle the app's main conversion button.
 */
const IN_APP_ACTIONS = /Apply on company site|prep kit/i;
const PUBLIC_ACTIONS = /Apply on company site|prep kit|Match your résumé|Upload your résumé|view contacts/i;
const actions = (c: HTMLElement, labels: RegExp) =>
  Array.from(c.querySelectorAll<HTMLElement>("a,button")).filter((el) => labels.test(el.textContent ?? ""));

async function publicApply() {
  fetchPublicJob.mockResolvedValue(publicJob());

  const { container } = render(await PublicJobPage({ params: Promise.resolve({ id: ID }) }));
  return container as HTMLElement;
}

async function inAppApply() {
  fetchJobDetail.mockResolvedValue(inAppJob());
  const { container } = render(<JobDetail jobId={ID} />);
  await screen.findByText("Backend Engineer");
  return container as HTMLElement;
}

/**
 * Both Apply controls, in document order: the header's (the accent primary) and
 * the rail's (the bordered secondary). Comparing both covers each variant, and
 * `border` is the only thing that tells them apart.
 *
 * ⚠️ Found by what it SAYS, not by href: the in-app header also links the
 * company NAME to the same URL, and that one is a plain text link, so matching
 * on the href silently compares the wrong two controls. That is what the first
 * run of this test did.
 */
const appliesIn = (c: HTMLElement) => {
  const els = Array.from(c.querySelectorAll<HTMLElement>("a")).filter(
    (a) => a.getAttribute("href") === APPLY && /Apply on company site/.test(a.textContent ?? ""),
  );
  if (els.length !== 2) throw new Error(`expected 2 apply controls, found ${els.length}`);
  return els;
};

afterEach(() => {
  cleanup();
  prep.ready = false;
});

describe("the chrome a job posting renders in", () => {
  it("gives Apply the same shape on the public page and in the app", async () => {
    const pub = appliesIn(await publicApply()).map(shapeOf);
    cleanup();
    const app = appliesIn(await inAppApply()).map(shapeOf);

    // The comparison is the test. Spelled out so a failure names the property.
    expect(app).toEqual(pub);
    // Positive controls: two shapes of empty strings would "agree" too, and
    // the primary and secondary must not have collapsed into one style.
    expect(pub.map((s) => s.minHeight)).toEqual(["44px", "44px"]);
    expect(pub[0].background).toBe("var(--accent)");
    expect(pub[1].border).toContain("var(--border)");
  });

  it("keeps every job action at or above the 44px touch target, on both", async () => {
    const floor = (els: HTMLElement[]) =>
      els.map((el) => [el.textContent?.trim().slice(0, 28), el.style.minHeight || "(none)"]);

    const pub = actions(await publicApply(), PUBLIC_ACTIONS);
    expect(pub).toHaveLength(6);
    expect(floor(pub).filter(([, h]) => h !== "44px")).toEqual([]);

    cleanup();
    // The in-app pane sized these by padding alone and carried no floor at all.
    const app = actions(await inAppApply(), IN_APP_ACTIONS);
    expect(app).toHaveLength(3);
    expect(floor(app).filter(([, h]) => h !== "44px")).toEqual([]);
  });

  it("gives a content card the same padding and heading on both", async () => {
    // The other two pairs the copy had drifted on: the heading was written out
    // three times byte-identically, and the padding of the same three cards had
    // become 24px, 26px and 22px.
    //
    // ⚠️ "Job details" is in here because it is the pair that actually
    // disagreed (22px in the app against 24px on the page). The description
    // card is the one of the three that happened to agree already, so on its
    // own this assertion passed before the change too — it guards the next
    // drift rather than proving this one.
    const cards = (c: HTMLElement) =>
      ["Job details", "Full job description"].map((title) => {
        const h = Array.from(c.querySelectorAll<HTMLElement>("h2")).find((el) => el.textContent === title);
        if (!h) throw new Error(`no "${title}" card on this surface`);
        const card = h.closest<HTMLElement>("[style*='padding']");
        return { title, font: `${h.style.fontSize}/${h.style.fontWeight}`, margin: h.style.margin, pad: card?.style.padding ?? "" };
      });

    const pub = cards(await publicApply());
    cleanup();
    const app = cards(await inAppApply());

    expect(app).toEqual(pub);
    for (const c of pub) expect(c).toMatchObject({ font: "16px/700", margin: "0px 0px 14px", pad: "24px 28px" });
  });

  it("fills a job action with --accent and writes on it with --on-fill", async () => {
    // Not a raw #fff: the hue tokens invert between themes, so one hardcoded
    // foreground cannot be right in both (DESIGN.md §2).
    const primaries = actions(await publicApply(), PUBLIC_ACTIONS).filter((el) => el.style.background.includes("--accent"));
    expect(primaries.length).toBeGreaterThan(0);
    for (const el of primaries) expect(el.style.color).toContain("--on-fill");
  });

  /**
   * The reported bug this rule exists for: the prep-kit button shipped an
   * `--accent-ink` label on an `--accent` fill — dark blue on blue, "not
   * visible". It was held by a source pin in `lib/__tests__/inkOnFill.test.ts`
   * matching the button's literal text, which this change rewrote. Pinned here
   * on what renders instead, in both of its states, because that is reachable
   * and a pin on the source shape is not the thing anyone looks at.
   */
  it("labels the prep-kit button for its own background in both states", async () => {
    const prepButton = (c: HTMLElement) => {
      const el = Array.from(c.querySelectorAll<HTMLElement>("button")).find((b) =>
        /prep kit/i.test(b.textContent ?? ""),
      );
      if (!el) throw new Error("no prep-kit button");
      return el;
    };

    // Not ready: a solid accent fill, so --on-fill text.
    let b = prepButton(await inAppApply());
    expect(b.textContent).toMatch(/Generate prep kit/);
    expect(b.style.background).toBe("var(--accent)");
    expect(b.style.color).toBe("var(--on-fill)");

    cleanup();
    prep.ready = true;

    // Ready: a pale green TINT, where the -ink token is the correct pairing.
    b = prepButton(await inAppApply());
    expect(b.textContent).toMatch(/Open prep kit/);
    expect(b.style.background).toContain("var(--green-ink) 12%");
    expect(b.style.color).toBe("var(--green-ink)");
  });
});
