/**
 * Embedding neighbours for "Similar roles", and the title-word fallback.
 *
 * The behaviour that matters: whatever goes wrong with the neighbour call, the
 * page keeps the list it had before, and no row ever claims a match.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SimilarJobsCards from "@/components/seo/SimilarJobsCards";
import {
  JOB_REVALIDATE_SECONDS,
  SIMILAR_TIMEOUT_MS,
  fetchSimilarJobs,
  type PublicJob,
  type SimilarJob,
} from "@/lib/publicJobs";

const ID = "3f2b1c9e-8a47-4d1e-9c55-0a1b2c3d4e5f";
const otherId = (n: number) => `3f2b1c9e-8a47-4d1e-9c55-${String(n).padStart(12, "0")}`;

const neighbour = (n: number, title: string): SimilarJob => ({
  id: otherId(n),
  title,
  company: `Near ${n}`,
  companySlug: `near-${n}`,
  companyDomain: "",
  location: "Austin, TX",
  workModel: "remote",
  employmentType: "full_time",
});

const job = (n: number, title: string, company: string): PublicJob => ({
  ...neighbour(n, title),
  company,
  companySlug: company.toLowerCase(),
  url: "https://example.com",
  postedAt: null,
  description: "",
  salaryMin: null,
  salaryMax: null,
  salaryCurrency: null,
  salaryPeriod: null,
  industry: null,
});

const current = job(0, "Backend Engineer", "Acme");
// What the title matcher picks when there are no neighbours.
const pool = [job(90, "Backend Engineer", "Titleco"), job(91, "Backend Developer", "Wordco")];

const similarTitles = () => {
  const heading = screen.queryByRole("heading", { name: "Similar roles" });
  if (!heading) return [];
  return Array.from(heading.parentElement!.querySelectorAll("a")).map((a) => a.textContent ?? "");
};

afterEach(cleanup);

describe("SimilarJobsCards with neighbours", () => {
  it("shows the neighbours in the order given, instead of the title matches", () => {
    render(<SimilarJobsCards job={current} pool={pool} nearest={[neighbour(1, "Platform Developer"), neighbour(2, "API Engineer")]} />);
    const rows = similarTitles();
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain("Platform Developer");
    expect(rows[1]).toContain("API Engineer");
    expect(screen.queryByText(/Titleco/)).toBeNull();
  });

  it("claims no match percentage", () => {
    const { container } = render(<SimilarJobsCards job={current} pool={[]} nearest={[neighbour(1, "A"), neighbour(2, "B")]} />);
    expect(container.textContent).not.toMatch(/%|\bmatch\b/i);
  });

  it("shows at most five and never the posting itself", () => {
    const nearest = [{ ...neighbour(0, "Itself") }, ...[1, 2, 3, 4, 5, 6].map((n) => neighbour(n, `Role ${n}`))];
    render(<SimilarJobsCards job={current} pool={[]} nearest={nearest} />);
    const rows = similarTitles();
    expect(rows).toHaveLength(5);
    expect(rows.join()).not.toContain("Itself");
  });

  it.each([
    ["no answer", null],
    ["an empty answer", []],
    ["a single neighbour", [neighbour(1, "Lonely Role")]],
  ])("falls back to the title list on %s", (_name, nearest) => {
    render(<SimilarJobsCards job={current} pool={pool} nearest={nearest} />);
    const rows = similarTitles();
    expect(rows).toHaveLength(2);
    expect(rows.join()).toContain("Titleco");
    expect(screen.queryByText("Lonely Role")).toBeNull();
  });

  it("shows neighbours even when the public index could not be read", () => {
    render(<SimilarJobsCards job={current} pool={[]} nearest={[neighbour(1, "A"), neighbour(2, "B")]} />);
    expect(similarTitles()).toHaveLength(2);
  });
});

describe("fetchSimilarJobs", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  const respond = (status: number, body: unknown) =>
    Promise.resolve(new Response(typeof body === "string" ? body : JSON.stringify(body), { status }));

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://api.example.test");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("asks for this posting's neighbours, cached as long as the page, with a short timeout", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    fetchMock.mockReturnValue(respond(200, { jobs: [neighbour(1, "API Engineer")] }));

    expect(await fetchSimilarJobs(ID)).toEqual([neighbour(1, "API Engineer")]);
    expect(fetchMock).toHaveBeenCalledWith(
      `https://api.example.test/api/seo/jobs/${ID}/similar`,
      expect.objectContaining({ next: { revalidate: JOB_REVALIDATE_SECONDS } }),
    );
    expect(timeout).toHaveBeenCalledWith(SIMILAR_TIMEOUT_MS);
    expect(SIMILAR_TIMEOUT_MS).toBeLessThanOrEqual(2500);
  });

  it("drops rows that could not be linked or read", async () => {
    fetchMock.mockReturnValue(respond(200, {
      jobs: [null, { id: "../admin", title: "x", company: "y" }, { id: otherId(2), title: "", company: "y" }, neighbour(1, "Kept")],
    }));
    expect((await fetchSimilarJobs(ID))?.map((row) => row.title)).toEqual(["Kept"]);
  });

  it.each([
    ["an older API without the route", () => respond(404, { error: "not_found" })],
    ["a server error", () => respond(502, { jobs: [] })],
    ["a body that is not JSON", () => respond(200, "<html>")],
    ["a body without a list", () => respond(200, { jobs: "no" })],
    ["a timeout", () => Promise.reject(new DOMException("timed out", "TimeoutError"))],
  ])("returns null, without throwing, on %s", async (_name, answer) => {
    fetchMock.mockImplementation(answer);
    await expect(fetchSimilarJobs(ID)).resolves.toBeNull();
  });

  it("does not call the API for something that is not a posting id", async () => {
    expect(await fetchSimilarJobs("not/an id")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
