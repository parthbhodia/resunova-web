/**
 * Embedding neighbours for "Similar roles".
 *
 * The behaviour that matters: whatever goes wrong with the neighbour call, the
 * page shows no card rather than a broken one, and no row ever claims a match.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SimilarJobsCards from "@/components/seo/SimilarJobsCards";
import {
  JOB_REVALIDATE_SECONDS,
  SIMILAR_TIMEOUT_MS,
  fetchMoreAtCompany,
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

const posting = (n: number, title: string, company: string): PublicJob => ({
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

const current = posting(0, "Backend Engineer", "Acme");

const cardTitles = (name: string | RegExp) => {
  const heading = screen.queryByRole("heading", { name });
  if (!heading) return [];
  return Array.from(heading.parentElement!.querySelectorAll("a")).map((a) => a.textContent ?? "");
};

const similarTitles = () => {
  const heading = screen.queryByRole("heading", { name: "Similar roles" });
  if (!heading) return [];
  return Array.from(heading.parentElement!.querySelectorAll("a")).map((a) => a.textContent ?? "");
};

afterEach(cleanup);

describe("SimilarJobsCards with neighbours", () => {
  it("shows the neighbours in the order given", () => {
    render(<SimilarJobsCards job={current} nearest={[neighbour(1, "Platform Developer"), neighbour(2, "API Engineer")]} />);
    const rows = similarTitles();
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain("Platform Developer");
    expect(rows[1]).toContain("API Engineer");
  });

  it("claims no match percentage", () => {
    const { container } = render(<SimilarJobsCards job={current} nearest={[neighbour(1, "A"), neighbour(2, "B")]} />);
    expect(container.textContent).not.toMatch(/%|\bmatch\b/i);
  });

  it("shows at most five and never the posting itself", () => {
    const nearest = [{ ...neighbour(0, "Itself") }, ...[1, 2, 3, 4, 5, 6].map((n) => neighbour(n, `Role ${n}`))];
    render(<SimilarJobsCards job={current} nearest={nearest} />);
    const rows = similarTitles();
    expect(rows).toHaveLength(5);
    expect(rows.join()).not.toContain("Itself");
  });

  it.each([
    ["no answer", null],
    ["an empty answer", []],
    ["a single neighbour", [neighbour(1, "Lonely Role")]],
    ["only the posting itself and one other", [neighbour(0, "Itself"), neighbour(1, "Lonely Role")]],
  ])("renders no card on %s", (_name, nearest) => {
    const { container } = render(<SimilarJobsCards job={current} nearest={nearest} />);
    expect(container.innerHTML).toBe("");
    expect(screen.queryByText("Lonely Role")).toBeNull();
  });

  it("has no card for more roles at the employer when there is no answer for it", () => {
    render(<SimilarJobsCards job={current} nearest={[neighbour(1, "A"), neighbour(2, "B")]} />);
    expect(screen.queryByRole("heading", { name: /More roles at/ })).toBeNull();
  });
});

describe("SimilarJobsCards: more roles at the employer", () => {
  const atAcme = (n: number, title: string): SimilarJob => ({ ...neighbour(n, title), company: "Acme", companySlug: "acme" });

  it("names the employer and lists its other roles in the order given", () => {
    render(<SimilarJobsCards job={current} atCompany={[atAcme(1, "Data Engineer"), atAcme(2, "Designer")]} />);
    const rows = cardTitles("More roles at Acme");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain("Data Engineer");
    expect(rows[1]).toContain("Designer");
  });

  it("shows both cards when both have rows", () => {
    render(
      <SimilarJobsCards
        job={current}
        nearest={[neighbour(1, "A"), neighbour(2, "B")]}
        atCompany={[atAcme(3, "C"), atAcme(4, "D")]}
      />,
    );
    expect(similarTitles()).toHaveLength(2);
    expect(cardTitles("More roles at Acme")).toHaveLength(2);
  });

  it("shows at most five and never the posting itself", () => {
    const rows = [atAcme(0, "Itself"), ...[1, 2, 3, 4, 5, 6].map((n) => atAcme(n, `Role ${n}`))];
    render(<SimilarJobsCards job={current} atCompany={rows} />);
    const shown = cardTitles("More roles at Acme");
    expect(shown).toHaveLength(5);
    expect(shown.join()).not.toContain("Itself");
  });

  it.each([
    ["no answer", null],
    ["an empty answer", []],
    ["a single role", [atAcme(1, "Lonely Role")]],
  ])("renders no employer card on %s", (_name, atCompany) => {
    render(<SimilarJobsCards job={current} nearest={[neighbour(8, "A"), neighbour(9, "B")]} atCompany={atCompany} />);
    expect(screen.queryByRole("heading", { name: /More roles at/ })).toBeNull();
    expect(similarTitles()).toHaveLength(2);
  });

  it("claims no match percentage", () => {
    const { container } = render(<SimilarJobsCards job={current} atCompany={[atAcme(1, "A"), atAcme(2, "B")]} />);
    expect(container.textContent).not.toMatch(/%|\bmatch\b/i);
  });
});

describe("fetchMoreAtCompany", () => {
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

  it("asks for this posting's employer, cached as long as the page, with a short timeout", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    fetchMock.mockReturnValue(respond(200, { jobs: [neighbour(1, "Data Engineer")] }));
    expect(await fetchMoreAtCompany(ID)).toEqual([neighbour(1, "Data Engineer")]);
    expect(fetchMock).toHaveBeenCalledWith(
      `https://api.example.test/api/seo/jobs/${ID}/more-at-company`,
      expect.objectContaining({ next: { revalidate: JOB_REVALIDATE_SECONDS } }),
    );
    expect(timeout).toHaveBeenCalledWith(SIMILAR_TIMEOUT_MS);
  });

  it.each([
    ["an API that has not deployed the route", () => respond(404, { error: "not_found" })],
    ["a server error", () => respond(502, { jobs: [] })],
    ["a timeout", () => Promise.reject(new DOMException("timed out", "TimeoutError"))],
  ])("returns null, without throwing, on %s", async (_name, answer) => {
    fetchMock.mockImplementation(answer);
    await expect(fetchMoreAtCompany(ID)).resolves.toBeNull();
  });

  it("does not call the API for something that is not a posting id", async () => {
    expect(await fetchMoreAtCompany("not/an id")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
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
