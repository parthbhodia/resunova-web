/**
 * The rules of the request-budget check (scripts/request-budget.mjs), which CI
 * runs against a real `next start`. These pin what each rule sees, so a later
 * edit cannot quietly make the check pass everything.
 */
import { describe, expect, it } from "vitest";
import {
  KB,
  MB,
  NEXT_CACHE_LIMIT_BYTES,
  apiAnswer,
  evaluateRender,
  routes,
} from "@/scripts/request-budget.mjs";

const route = { label: "job page", path: "/jobs/x/", maxBytes: 64 * KB, maxRequests: 4, why: "test" };
const ok = (path: string, bytes: number) => ({ path, status: 200, bytes });
const size = (pathname: string, query = "") =>
  JSON.stringify(apiAnswer(pathname, new URLSearchParams(query))).length;

describe("evaluateRender", () => {
  it("passes a render within its budget", () => {
    expect(evaluateRender(route, 200, [ok("/api/jobs/1", 6 * KB), ok("/api/seo/jobs/1/similar", KB)])).toEqual([]);
  });

  it("fails the job page as it was: one 4 MB response", () => {
    const problems = evaluateRender(route, 200, [ok("/api/jobs/1", 6 * KB), ok("/api/seo/jobs?max_postings=5000", 4.3 * MB)]);
    expect(problems.join("\n")).toMatch(/cannot cache/);
    expect(problems.join("\n")).toMatch(/budget is 64\.0 KB/);
  });

  it("fails one response over 2 MB even when the route's own budget is larger", () => {
    const big = { ...route, maxBytes: 10 * MB };
    expect(evaluateRender(big, 200, [ok("/api/x", NEXT_CACHE_LIMIT_BYTES + 1)]).join()).toMatch(/cannot cache/);
    expect(evaluateRender(big, 200, [ok("/api/x", NEXT_CACHE_LIMIT_BYTES)])).toEqual([]);
  });

  it("fails a total over budget made of small responses", () => {
    const many = Array.from({ length: 4 }, (_, i) => ok(`/api/${i}`, 20 * KB));
    expect(evaluateRender(route, 200, many).join()).toMatch(/budget is 64\.0 KB/);
  });

  it("fails more requests than the budget allows", () => {
    const many = Array.from({ length: 5 }, (_, i) => ok(`/api/${i}`, 100));
    expect(evaluateRender(route, 200, many).join()).toMatch(/made 5 API requests; the budget is 4/);
  });

  it("fails a render it cannot see: no API request at all", () => {
    expect(evaluateRender(route, 200, []).join()).toMatch(/made no API request/);
  });

  it("fails an endpoint the fake API does not serve, so its cost gets measured", () => {
    expect(evaluateRender(route, 200, [{ path: "/api/new", status: 404, bytes: 20 }]).join()).toMatch(/does not serve/);
  });

  it("fails a page that does not answer 200", () => {
    expect(evaluateRender(route, 500, [ok("/api/jobs/1", KB)]).join()).toMatch(/HTTP 500/);
  });
});

describe("the fake API answers at production size", () => {
  it("does not serve the retired full list, so a render that asks for it fails", () => {
    expect(apiAnswer("/api/seo/jobs", new URLSearchParams("max_age_days=90&max_postings=5000"))).toBeNull();
    expect(evaluateRender(route, 200, [{ path: "/api/seo/jobs?max_postings=5000", status: 404, bytes: 20 }]).join()).toMatch(/does not serve/);
  });

  it("serves the sitemap's 20,000 URLs under 2 MB", () => {
    const bytes = size("/api/seo/job-urls", "max_urls=20000");
    expect(bytes).toBeGreaterThan(MB);
    expect(bytes).toBeLessThan(NEXT_CACHE_LIMIT_BYTES);
  });

  it("serves the small endpoints small", () => {
    expect(size("/api/seo/jobs-page", "per_page=50")).toBeLessThan(32 * KB);
    expect(size("/api/seo/jobs/3f2b1c9e-8a47-4d1e-9c55-000000000001/similar")).toBeLessThan(4 * KB);
    expect(size("/api/seo/jobs/3f2b1c9e-8a47-4d1e-9c55-000000000001/more-at-company")).toBeLessThan(4 * KB);
    expect(size("/api/jobs/3f2b1c9e-8a47-4d1e-9c55-000000000001")).toBeLessThan(16 * KB);
  });

  it("answers nothing for an endpoint it does not know", () => {
    expect(apiAnswer("/api/something-new", new URLSearchParams())).toBeNull();
  });
});

describe("routes", () => {
  it("covers every page that calls the API while rendering, each with a reason", () => {
    const list = routes("3f2b1c9e-8a47-4d1e-9c55-000000000001");
    expect(list.map((r) => r.path)).toEqual([
      "/jobs/3f2b1c9e-8a47-4d1e-9c55-000000000001/",
      "/jobs/",
      "/jobs/?page=2",
      "/sitemap.xml",
    ]);
    for (const r of list) {
      expect(r.maxBytes).toBeLessThanOrEqual(NEXT_CACHE_LIMIT_BYTES);
      expect(r.why.length).toBeGreaterThan(0);
    }
  });

  it("keeps the per-posting page small", () => {
    expect(routes("x")[0].maxBytes).toBeLessThanOrEqual(64 * KB);
  });
});
