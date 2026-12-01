/**
 * The public job page, rendered from a posting the API holds right now.
 *
 * Three outcomes matter and they must stay three: an open posting renders; a
 * closed or unknown one is a real 404; an API that cannot answer is an error,
 * not a 404 (a 404 would be cached and would tell search the job is gone).
 */
import { cleanup, render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JOB_REVALIDATE_SECONDS, PublicJobsUnavailableError, type PublicJob } from "@/lib/publicJobs";

const fetchPublicJob = vi.fn();
vi.mock("@/lib/publicJobs", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/publicJobs")>()),
  fetchPublicJob: (id: string) => fetchPublicJob(id),
}));

/**
 * Who is reading. Defaults to `null`, which is what the real hook returns on a
 * first render anyway (and in a test env with no Supabase), so every other test
 * in this file behaves exactly as it did before this mock existed.
 */
const reader: { signedIn: boolean | null } = { signedIn: null };
vi.mock("@/hooks/useReaderSignedIn", () => ({ useReaderSignedIn: () => reader.signedIn }));

// The signed-in redirect has its own tests (openJobInApp.test.tsx). Left real
// here, the signed-in cases below would navigate away from the page they are
// reading, and jsdom does not implement navigation.
vi.mock("@/components/seo/OpenJobInApp", () => ({ default: () => null }));

import JobsIndexPage, { generateMetadata as generateListMetadata } from "@/app/(marketing)/jobs/page";
import PublicJobPage, { generateMetadata, generateStaticParams } from "@/app/(marketing)/jobs/[id]/page";

const ID = "3f2b1c9e-8a47-4d1e-9c55-0a1b2c3d4e5f";
const job = (over: Partial<PublicJob> = {}): PublicJob => ({
  id: ID,
  title: "Backend Engineer",
  company: "Stripe",
  companySlug: "stripe",
  companyDomain: "stripe.com",
  url: "https://stripe.com/jobs/1",
  location: "New York, NY",
  postedAt: "2026-11-20T00:00:00+00:00",
  description: "Build payment systems at scale.",
  salaryMin: null,
  salaryMax: null,
  salaryCurrency: null,
  salaryPeriod: null,
  workModel: "hybrid",
  employmentType: "full_time",
  industry: "Fintech",
  country: null,
  ...over,
});
const params = (id = ID) => ({ params: Promise.resolve({ id }) });
const ldBlocks = (c: HTMLElement) =>
  Array.from(c.querySelectorAll('script[type="application/ld+json"]')).map((s) => JSON.parse(s.textContent || "{}"));

afterEach(() => {
  cleanup();
  fetchPublicJob.mockReset();
  vi.unstubAllGlobals();
  reader.signedIn = null;
});

describe("public job page: an open posting", () => {
  it("renders the posting and its JobPosting structured data", async () => {
    fetchPublicJob.mockResolvedValue(job());
    const { container } = render(await PublicJobPage(params()));
    expect(container.querySelector("h1")?.textContent).toBe("Backend Engineer");
    expect(container.textContent).toContain("Stripe");
    expect(container.textContent).toContain("Build payment systems at scale.");
    expect(container.querySelector('a[href="https://stripe.com/jobs/1"]')).toBeTruthy();
    const [ld] = ldBlocks(container);
    expect(ld["@type"]).toBe("JobPosting");
    expect(ld.title).toBe("Backend Engineer");
    expect(ld.url).toBe(`https://www.resunova.io/jobs/${ID}/`);
    expect(fetchPublicJob).toHaveBeenCalledWith(ID);
  });

  // The full list (`GET /api/seo/jobs`) was about 5 MB. Over Next's 2 MB cache
  // limit, so it was downloaded again on every render, and crawlers render job
  // pages about twice a second: that was most of a $41 week of Railway egress.
  // The endpoint is retired; this pins what a render may still ask for.
  it("asks the API only for its side cards, never the retired full list", async () => {
    const fetchSpy = vi.fn(async () => new Response("Not Found", { status: 404 }));
    vi.stubGlobal("fetch", fetchSpy);
    fetchPublicJob.mockResolvedValue(job());
    render(await PublicJobPage(params()));
    const paths = fetchSpy.mock.calls.map((call) => new URL(String((call as unknown[])[0])).pathname);
    expect(paths.sort()).toEqual([`/api/seo/jobs/${ID}/more-at-company`, `/api/seo/jobs/${ID}/similar`]);
  });

  it("carries a Home › Jobs › posting breadcrumb trail", async () => {
    fetchPublicJob.mockResolvedValue(job());
    const { container } = render(await PublicJobPage(params()));
    const crumbs = ldBlocks(container).find((b) => b["@type"] === "BreadcrumbList");
    expect(crumbs?.itemListElement.map((i: { position: number; name: string; item: string }) => [i.position, i.name, i.item])).toEqual([
      [1, "Home", "https://www.resunova.io/"],
      [2, "Jobs", "https://www.resunova.io/jobs/"],
      [3, "Backend Engineer at Stripe", `https://www.resunova.io/jobs/${ID}/`],
    ]);
  });

  it("claims no expiry date, however long ago the job was posted", async () => {
    fetchPublicJob.mockResolvedValue(job({ postedAt: "2020-01-01T00:00:00+00:00" }));
    const { container } = render(await PublicJobPage(params()));
    const [ld] = ldBlocks(container);
    expect(ld.datePosted).toBe("2020-01-01T00:00:00+00:00");
    expect(ld).not.toHaveProperty("validThrough");
  });

  it("states the employment type and country in the values Google accepts", async () => {
    fetchPublicJob.mockResolvedValue(job({ employmentType: "internship", location: "Austin, TX" }));
    const { container } = render(await PublicJobPage(params()));
    const [ld] = ldBlocks(container);
    expect(ld.employmentType).toBe("INTERN");
    expect(ld.jobLocation.address.addressCountry).toBe("US");
  });

  it("names no country when the location does not say one", async () => {
    fetchPublicJob.mockResolvedValue(job({ location: "Giza" }));
    const { container } = render(await PublicJobPage(params()));
    const [ld] = ldBlocks(container);
    expect(ld.jobLocation.address).toEqual({ "@type": "PostalAddress", addressLocality: "Giza" });
  });

  it("is offered to search, with its own canonical address", async () => {
    fetchPublicJob.mockResolvedValue(job());
    const meta = await generateMetadata(params());
    expect(meta.title).toBe("Backend Engineer at Stripe");
    expect(meta.robots).toEqual({ index: true, follow: true });
    expect(meta.alternates?.canonical).toBe(`https://www.resunova.io/jobs/${ID}/`);
  });
});

describe("public job page: laid out like the job inside the app", () => {
  const rendered = async (over: Partial<PublicJob> = {}) => {
    fetchPublicJob.mockResolvedValue(job(over));
    return render(await PublicJobPage(params())).container;
  };
  const factLabels = (c: HTMLElement) =>
    Array.from(c.querySelectorAll("h2"))
      .find((h) => h.textContent === "Job details")
      ?.parentElement?.textContent ?? "";

  it("shows only the facts the posting states, labelled the way the app labels them", async () => {
    const c = await rendered({
      salaryMin: 120000, salaryMax: 150000, salaryCurrency: "USD", salaryPeriod: "year", salarySource: "jd",
      employmentType: "full_time", workModel: "hybrid", seniority: "senior", industry: "Fintech",
    });
    const facts = factLabels(c);
    expect(facts).toContain("$120,000 - $150,000 a year");
    expect(facts).toContain("Estimated from the job description");
    expect(facts).toContain("Full-time");
    expect(facts).toContain("Hybrid");
    expect(facts).toContain("Senior");
    expect(facts).toContain("Fintech");
  });

  it("never invents a job type or level the posting did not state", async () => {
    const c = await rendered({ employmentType: null, seniority: null });
    expect(factLabels(c)).not.toContain("Job type");
    expect(factLabels(c)).not.toContain("Level");
    expect(c.textContent).not.toContain("Full-time");
  });

  it("renders the description as headings and lists, all of it in the HTML", async () => {
    const c = await rendered({
      description: "About the role\n\nWe build payments.\n\nRequirements:\n- 5 years of Go\n- Postgres",
    });
    expect(Array.from(c.querySelectorAll("h3")).map((h) => h.textContent)).toEqual(["About the role", "Requirements:"]);
    expect(Array.from(c.querySelectorAll("li")).map((li) => li.textContent)).toEqual(["5 years of Go", "Postgres"]);
  });

  it("offers Apply in the header and the rail", async () => {
    const c = await rendered();
    expect(c.querySelectorAll('a[href="https://stripe.com/jobs/1"]').length).toBe(2);
  });

  /*
   * ⚠️ THIS PAIR REPLACED A TEST THAT ASSERTED THE BUG.
   *
   * It read: the header links to `/?view=jobs&job=<id>` saying "Match your
   * résumé", AND the rail links to `/?view=analyze` saying "Upload your
   * résumé". Both were true, which was the defect: one posting, one page, two
   * different stories, decided by which button the reader happened to press.
   * A signed-out visitor pressing the header was told to match a résumé we do
   * not have, and landed in the in-app view, which asks them to sign in; the
   * rail, two inches below, correctly offered them a free scan.
   *
   * Both rows go through `MatchResumeAction` now, so the page has ONE answer
   * per reader. These two cases are what make that a behavioural claim rather
   * than a shape one: assert only the signed-out state and a header hardcoded
   * to Analyze would pass.
   */
  // By attribute, not a selector: jsdom's engine misreads "?" and "&" inside one.
  const hrefs = (c: HTMLElement, href: string) =>
    Array.from(c.querySelectorAll("a")).filter((a) => a.getAttribute("href") === href);

  it("offers a signed-out reader a scan, in both rows, and never claims a résumé is on file", async () => {
    reader.signedIn = false;
    const c = await rendered();
    expect(hrefs(c, "/?view=analyze").map((a) => a.textContent)).toEqual([
      "Upload your résumé",
      "Upload your résumé",
    ]);
    // The only in-app link is the one that says what it is; none claims a match.
    expect(hrefs(c, `/?view=jobs&job=${ID}`).map((a) => a.textContent)).toEqual(["Open in job feed"]);
  });

  it("offers every reader a way into the job feed, opened on this job, that crawlers skip", async () => {
    for (const signedIn of [false, true]) {
      reader.signedIn = signedIn;
      const c = await rendered();
      const link = hrefs(c, `/?view=jobs&job=${ID}`).filter((a) => a.textContent === "Open in job feed");
      expect(link).toHaveLength(1);
      expect(link[0].getAttribute("rel")).toBe("nofollow");
      cleanup();
    }
  });

  it("sends a signed-in reader to the match against the résumé they already have", async () => {
    reader.signedIn = true;
    const c = await rendered();
    // Three: both résumé rows plus the interview-prep action, which opens the
    // same job in the app.
    const inApp = hrefs(c, `/?view=jobs&job=${ID}`);
    expect(inApp.filter((a) => a.textContent === "Match your résumé")).toHaveLength(2);
    expect(inApp.length).toBeGreaterThanOrEqual(2);
    expect(hrefs(c, "/?view=analyze")).toHaveLength(0);
    expect(c.textContent).not.toContain("Upload your résumé");
  });

  it("names the extracted requirement count when there is one, and does not claim one when there is not", async () => {
    expect((await rendered({ totalRequirements: 13 })).textContent).toContain("13 requirements extracted from this posting");
    cleanup();
    expect((await rendered({ totalRequirements: 0 })).textContent).not.toContain("requirements extracted");
  });
});

describe("public job page: an open posting too thin to index", () => {
  const thin = () => job({ postedAt: null, location: "12 locations" });

  it("still renders for the person holding the link, with no JobPosting markup", async () => {
    fetchPublicJob.mockResolvedValue(thin());
    const { container } = render(await PublicJobPage(params()));
    expect(container.querySelector("h1")?.textContent).toBe("Backend Engineer");
    expect(ldBlocks(container)).toEqual([]);
  });

  it("is kept out of the index", async () => {
    fetchPublicJob.mockResolvedValue(thin());
    expect((await generateMetadata(params())).robots).toEqual({ index: false, follow: true });
  });

  it("a posting outside the US is kept out of the index too", async () => {
    fetchPublicJob.mockResolvedValue(job({ country: "GB" }));
    expect((await generateMetadata(params())).robots).toEqual({ index: false, follow: true });
  });
});

describe("public job page: a posting that is gone", () => {
  it("is a real 404, not a rendered page", async () => {
    fetchPublicJob.mockResolvedValue(null);
    await expect(PublicJobPage(params())).rejects.toMatchObject({
      digest: expect.stringMatching(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/),
    });
  });

  it("is kept out of the index and does not describe a job", async () => {
    fetchPublicJob.mockResolvedValue(null);
    const meta = await generateMetadata(params());
    expect(meta.title).toBe("Job not found");
    expect(meta.robots).toEqual({ index: false, follow: false });
  });
});

describe("public job page: an API that cannot answer", () => {
  it("errors the page instead of 404ing it, so it is not cached as 'gone'", async () => {
    fetchPublicJob.mockRejectedValue(new PublicJobsUnavailableError("HTTP 503"));
    const failure = await PublicJobPage(params()).then(
      () => null,
      (e: unknown) => e,
    );
    expect(failure).toBeInstanceOf(PublicJobsUnavailableError);
    expect((failure as { digest?: string }).digest ?? "").not.toMatch(/404|NOT_FOUND/);
  });

  it("errors the metadata too", async () => {
    fetchPublicJob.mockRejectedValue(new PublicJobsUnavailableError("HTTP 503"));
    await expect(generateMetadata(params())).rejects.toBeInstanceOf(PublicJobsUnavailableError);
  });
});

describe("jobs listing", () => {
  const fetchMock = vi.fn();
  // The list reads the API itself, so it is answered at the network.
  const answer = (status: number, body: unknown) =>
    fetchMock.mockImplementation(async () => new Response(JSON.stringify(body), { status }));
  const listed = (id: string, title: string) => ({ id, title, company: "Acme", location: "Austin, TX", workModel: "remote" });
  const at = (page?: string) => ({ searchParams: Promise.resolve(page === undefined ? {} : { page }) });
  const hrefs = (c: HTMLElement) => Array.from(c.querySelectorAll("nav a")).map((a) => [a.textContent, a.getAttribute("href")]);
  const digest = (p: Promise<unknown>) => p.then(() => "", (e: { digest?: string }) => e.digest ?? "");

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://api.example.test");
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    fetchMock.mockReset();
  });

  it("lists the postings the API returned, each linking to its own page", async () => {
    answer(200, {
      jobs: [listed("aaa-111", "Platform Engineer"), listed("bbb-222", "Data Analyst")],
      hasMore: false,
      generatedAt: "2026-11-24T10:00:00+00:00",
    });
    const { container } = render(await JobsIndexPage(at()));
    expect(container.querySelector('a[href^="/jobs/aaa-111"]')?.textContent).toBe("Platform Engineer");
    expect(container.querySelector('a[href^="/jobs/bbb-222"]')?.textContent).toBe("Data Analyst");
    expect(container.textContent).toContain("Updated November 24, 2026");
    expect(container.querySelector("nav")).toBeNull();
  });

  it("links the first page to the next one only", async () => {
    answer(200, { jobs: [listed("aaa-111", "Platform Engineer")], hasMore: true });
    const { container } = render(await JobsIndexPage(at()));
    expect(hrefs(container)).toEqual([["Older jobs", expect.stringMatching(/^\/jobs\/?\?page=2$/)]]);
  });

  it("asks for the requested page and links both ways", async () => {
    answer(200, { jobs: [listed("aaa-111", "Platform Engineer")], hasMore: true });
    const { container } = render(await JobsIndexPage(at("3")));
    expect(String(fetchMock.mock.calls[0][0])).toContain("/api/seo/jobs-page?max_age_days=90&per_page=50&page=3");
    expect(hrefs(container).map(([text]) => text)).toEqual(["Newer jobs", "Older jobs"]);
    expect(container.textContent).toContain("Page 3");
  });

  it("gives each page its own canonical address", async () => {
    expect((await generateListMetadata(at())).alternates?.canonical).toBe("https://www.resunova.io/jobs/");
    const third = await generateListMetadata(at("3"));
    expect(third.alternates?.canonical).toBe("https://www.resunova.io/jobs/?page=3");
    expect(third.title).toContain("Page 3");
  });

  it.each(["1", "0", "-2", "abc", "2.5", "9999999"])("sends ?page=%s back to /jobs/", async (page) => {
    expect(await digest(JobsIndexPage(at(page)))).toMatch(/NEXT_REDIRECT;.*;\/jobs\/;308/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("404s a page past the end instead of indexing an empty one", async () => {
    answer(200, { jobs: [], hasMore: false });
    expect(await digest(JobsIndexPage(at("900")))).toMatch(/404/);
  });

  it("says the board is being refreshed when a healthy API returns no postings", async () => {
    answer(200, { jobs: [], hasMore: false });
    const { container } = render(await JobsIndexPage(at()));
    expect(container.textContent).toContain("being refreshed");
  });

  it("errors on an API outage instead of drawing an empty board", async () => {
    answer(502, { jobs: [] });
    await expect(JobsIndexPage(at())).rejects.toBeInstanceOf(PublicJobsUnavailableError);
  });
});

describe("public job page route config", () => {
  const src = readFileSync(join(__dirname, "..", "..", "app", "(marketing)", "jobs", "[id]", "page.tsx"), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

  it("renders any open posting on demand, not only those that existed at the last deploy", () => {
    expect(src).toMatch(/export const dynamicParams = true/);
    expect(src).not.toMatch(/dynamicParams = false/);
    expect(src).not.toMatch(/force-static/);
  });

  it("generates nothing at build time, so a build never depends on the API", () => {
    expect(generateStaticParams()).toEqual([]);
  });

  it("rebuilds a posting at most once a day, the window the data layer declares", () => {
    expect(JOB_REVALIDATE_SECONDS).toBe(86400);
    const literal = /export const revalidate = (\d+);/.exec(src);
    expect(literal).not.toBeNull();
    expect(Number(literal![1])).toBe(JOB_REVALIDATE_SECONDS);
  });

  it("no longer reads a committed list of postings", () => {
    expect(src).not.toMatch(/jobsSeoData|PUBLIC_JOBS|getPublicJob/);
    expect(src).toMatch(/from "@\/lib\/publicJobs"/);
  });
});

describe("jobs listing route config", () => {
  const src = readFileSync(join(__dirname, "..", "..", "app", "(marketing)", "jobs", "page.tsx"), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

  it("renders per request and reads one live page of the list", () => {
    expect(src).toMatch(/export const dynamic = "force-dynamic"/);
    expect(src).not.toMatch(/force-static|jobsSeoData|PUBLIC_JOBS/);
    expect(src).toMatch(/fetchJobListPage/);
    expect(src).not.toMatch(/fetchPublicJobIndex|\/api\/seo\/jobs["?`]/);
  });
});
