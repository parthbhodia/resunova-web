/**
 * The /jobs/ summary: what the page accepts from the API, the small helpers it
 * draws with, and the page itself with and without a summary.
 */
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { jobsHubAnswer } from "@/scripts/request-budget.mjs";
import { feedHref, fetchJobsHub, fieldLabel, linePath, parseJobsHub, payLabel, percent } from "@/lib/jobsHub";
import JobsIndexPage from "@/app/(marketing)/jobs/page";

const hub = () => JSON.parse(JSON.stringify(jobsHubAnswer()));

describe("parseJobsHub", () => {
  it("reads the production-sized answer", () => {
    const h = parseJobsHub(hub())!;
    expect(h.totals.open).toBe(92251);
    expect(h.metros).toHaveLength(8);
    expect(h.featured[0].payTopUsd).toBe(185000);
    expect(h.realOpenings).toEqual({ checked: 27000, noReposts: 25800 });
  });

  it("refuses an answer it cannot draw", () => {
    expect(parseJobsHub(null)).toBeNull();
    expect(parseJobsHub({ ...hub(), version: 2 })).toBeNull();
    expect(parseJobsHub({ ...hub(), generatedAt: "soon" })).toBeNull();
    expect(parseJobsHub({ ...hub(), totals: { ...hub().totals, open: 0 } })).toBeNull();
    expect(parseJobsHub({ ...hub(), totals: { ...hub().totals, week: "many" } })).toBeNull();
  });

  it("drops malformed rows instead of the whole answer", () => {
    const raw = hub();
    raw.featured.push({ id: "", title: "No id" }, "junk");
    raw.metros.push({ slug: "x", label: "", count: 9 });
    raw.realOpenings = { checked: 10, noReposts: 11 };
    const h = parseJobsHub(raw)!;
    expect(h.featured).toHaveLength(6);
    expect(h.metros).toHaveLength(8);
    expect(h.realOpenings).toBeNull();
  });

  it("is small: production-sized answer under 12 KB", () => {
    expect(JSON.stringify(jobsHubAnswer()).length).toBeLessThan(12_000);
  });
});

describe("helpers", () => {
  it("names fields and pay the way a reader writes them", () => {
    expect(fieldLabel("skilled_trades")).toBe("Skilled trades");
    expect(fieldLabel("brand_new")).toBe("Brand new");
    expect(payLabel(185000)).toBe("$185k");
    expect(percent(25800, 27000)).toBe(96);
    expect(percent(1, 0)).toBe(0);
    expect(feedHref.company("AT&T")).toBe("/?view=jobs&company=AT%26T");
  });

  it("draws a line through every point inside the box", () => {
    const d = linePath([0, 10, 5], 100, 50, 5);
    expect(d.startsWith("M5.0 45.0")).toBe(true);
    expect(d).toContain("L50.0 5.0");
    expect(linePath([], 100, 50)).toBe("");
  });
});

describe("fetchJobsHub", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it("is null when the summary is missing, broken or unreachable", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://api.example.test");
    vi.stubGlobal("fetch", vi.fn(async () => new Response('{"error":"not_computed"}', { status: 404 })));
    expect(await fetchJobsHub()).toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>", { status: 200 })));
    expect(await fetchJobsHub()).toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("down"); }));
    expect(await fetchJobsHub()).toBeNull();
  });

  it("asks the stored-summary endpoint, cached for an hour", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://api.example.test/");
    const spy = vi.fn(async () => new Response(JSON.stringify(hub()), { status: 200 }));
    vi.stubGlobal("fetch", spy);
    expect((await fetchJobsHub())?.totals.week).toBe(28081);
    const [url, init] = spy.mock.calls[0] as unknown as [string, { next: { revalidate: number } }];
    expect(url).toBe("https://api.example.test/api/seo/jobs-hub");
    expect(init.next.revalidate).toBe(3600);
  });
});

describe("the /jobs/ page", () => {
  const listed = { jobs: [{ id: "aaa-111", title: "Platform Engineer", company: "Acme", location: "Austin, TX" }], hasMore: true, generatedAt: "2026-11-24T10:00:00+00:00" };
  const at = (page?: string) => ({ searchParams: Promise.resolve(page === undefined ? {} : { page }) });
  let hubAnswer: { status: number; body: unknown };
  const fetchMock = vi.fn(async (url: string) =>
    String(url).includes("/api/seo/jobs-hub")
      ? new Response(JSON.stringify(hubAnswer.body), { status: hubAnswer.status })
      : new Response(JSON.stringify(listed), { status: 200 }));

  beforeEach(() => {
    hubAnswer = { status: 200, body: hub() };
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://api.example.test");
  });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); fetchMock.mockClear(); });

  it("draws the summary above the list, with real numbers and its date", async () => {
    const { container } = render(await JobsIndexPage(at()));
    const text = container.textContent ?? "";
    expect(container.querySelectorAll("h1")).toHaveLength(1);
    expect(container.querySelector("h1")?.textContent).toBe("Find a job at the source: 1M+ jobs from company career sites");
    expect(text).toContain("92,251");
    expect(text).toContain("November 28, 2026");
    expect(text).toContain("28,081");
    expect(text).toContain("96%");
    expect(text).toContain("Metro City 0, ST");
    expect(text).not.toMatch(/\btoday\b/i);
    // the list is still the page
    expect(container.querySelector("#all-jobs a[href^='/jobs/aaa-111']")).not.toBeNull();
  });

  it("links only to places that exist", async () => {
    const { container } = render(await JobsIndexPage(at()));
    const hrefs = Array.from(container.querySelectorAll(".jh a")).map((a) => a.getAttribute("href") ?? "");
    for (const href of hrefs) {
      expect(href).toMatch(/^(\/jobs\/[\w-]+|#all-jobs|\/\?view=jobs&company=.+|\/\?view=analyze|\/templates\/?)$/);
    }
    expect(hrefs.filter((h) => h.startsWith("/jobs/"))).toHaveLength(6 + 5);
    // city and list tiles are counts, not links, until their pages exist
    expect(container.querySelectorAll(".jh-city a, .jh-list a")).toHaveLength(0);
    const form = container.querySelector("form[role='search']")!;
    expect(form.getAttribute("action")).toBe("/");
    expect((form.querySelector("input[name='view']") as HTMLInputElement).value).toBe("jobs");
  });

  it("is the plain list when there is no summary", async () => {
    hubAnswer = { status: 404, body: { error: "not_computed" } };
    const { container } = render(await JobsIndexPage(at()));
    expect(container.querySelector(".jh")).toBeNull();
    expect(container.querySelector("h1")?.textContent).toBe("Fresh jobs, open to everyone.");
  });

  it("does not read the summary on later pages", async () => {
    const { container } = render(await JobsIndexPage(at("2")));
    expect(container.querySelector(".jh")).toBeNull();
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes("jobs-hub"))).toBe(false);
  });

  it("leaves out the repost section when the share was not computed", async () => {
    hubAnswer = { status: 200, body: { ...hub(), realOpenings: null } };
    const { container } = render(await JobsIndexPage(at()));
    expect(container.textContent).not.toContain("no repost history");
  });
});
