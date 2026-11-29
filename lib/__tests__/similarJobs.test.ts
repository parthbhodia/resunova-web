import { describe, expect, it } from "vitest";
import {
  MIN_SIMILAR,
  pickMoreAtCompany,
  pickSimilarJobs,
  scoreSimilarity,
  similarityReason,
  titleOverlap,
  titleTokens,
} from "@/lib/similarJobs";
import type { PublicJob } from "@/lib/publicJobs";

function job(over: Partial<PublicJob> & { id: string; title: string; company: string }): PublicJob {
  return {
    companySlug: over.company.toLowerCase().replace(/\s+/g, "-"),
    companyDomain: "",
    url: "https://example.com",
    location: "",
    postedAt: null,
    description: "",
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: null,
    salaryPeriod: null,
    workModel: null,
    employmentType: null,
    industry: null,
    country: null,
    ...over,
  } as PublicJob;
}

describe("titleTokens", () => {
  it("keeps seniority and domain words, drops connectives", () => {
    const t = titleTokens("Senior Software Engineer, Enterprise Platform");
    expect(t.has("senior")).toBe(true);
    expect(t.has("platform")).toBe(true);
    // Connectives carry no role meaning.
    expect(titleTokens("Engineer of the Platform").has("the")).toBe(false);
  });

  it("survives punctuation without losing C++ or .NET style tokens", () => {
    expect(titleTokens("C++ Developer").has("c++")).toBe(true);
    expect(titleTokens("Node.js Engineer").has("node.js")).toBe(true);
  });
});

describe("titleOverlap", () => {
  it("scores a strict generalisation as a full match", () => {
    // Dividing by the union would punish the shorter title for being shorter,
    // when it is the same role stated more broadly.
    expect(titleOverlap("Senior Software Engineer, Platform", "Software Engineer")).toBe(1);
  });

  it("is zero for unrelated roles", () => {
    expect(titleOverlap("Registered Nurse", "Backend Engineer")).toBe(0);
  });
});

describe("scoreSimilarity", () => {
  it("REFUSES a candidate that shares no role word, however much metadata matches", () => {
    // Rule 1. This is the assertion that stops "Full-time · Remote" alone from
    // making a nurse and a backend engineer look like neighbours.
    const nurse = job({
      id: "a", title: "Registered Nurse", company: "Mercy",
      workModel: "remote", employmentType: "full_time", industry: "Health",
    });
    const dev = job({
      id: "b", title: "Backend Engineer", company: "Acme",
      workModel: "remote", employmentType: "full_time", industry: "Health",
    });
    expect(scoreSimilarity(nurse, dev)).toBe(0);
  });

  it("ranks a metadata match above a bare title match", () => {
    const current = job({ id: "a", title: "Software Engineer", company: "Acme", industry: "Fintech", workModel: "remote" });
    const withMeta = job({ id: "b", title: "Software Engineer", company: "B", industry: "Fintech", workModel: "remote" });
    const bare = job({ id: "c", title: "Software Engineer", company: "C" });
    expect(scoreSimilarity(current, withMeta)).toBeGreaterThan(scoreSimilarity(current, bare));
  });
});

describe("pickSimilarJobs", () => {
  const current = job({ id: "cur", title: "Senior Software Engineer", company: "Discord", industry: "Fintech" });

  it("excludes the posting being viewed", () => {
    expect(pickSimilarJobs(current, [current])).toEqual([]);
  });

  it("excludes the same employer, which pickMoreAtCompany owns instead", () => {
    // Otherwise one employer with many openings fills the card and "similar
    // roles" quietly means "more of this company".
    const sameCo = job({ id: "x", title: "Software Engineer", company: "Discord" });
    expect(pickSimilarJobs(current, [sameCo])).toEqual([]);
    expect(pickMoreAtCompany(current, [sameCo]).map((j) => j.id)).toEqual(["x"]);
  });

  it("collapses reposts of the same role at the same employer", () => {
    const a = job({ id: "1", title: "Software Engineer", company: "Acme" });
    const b = job({ id: "2", title: "software engineer", company: "ACME" });
    expect(pickSimilarJobs(current, [a, b]).length).toBe(1);
  });

  it("drops unrelated roles entirely", () => {
    const nurse = job({ id: "n", title: "Registered Nurse", company: "Mercy", industry: "Fintech" });
    expect(pickSimilarJobs(current, [nurse])).toEqual([]);
  });

  it("orders by score, then by how recent the posting is", () => {
    const strong = job({ id: "s", title: "Senior Software Engineer", company: "A", industry: "Fintech" });
    const weak = job({ id: "w", title: "Software Engineer", company: "B" });
    expect(pickSimilarJobs(current, [weak, strong]).map((j) => j.id)).toEqual(["s", "w"]);

    const older = job({ id: "o", title: "Senior Software Engineer", company: "C", postedAt: "2026-01-01T00:00:00Z" });
    const newer = job({ id: "n2", title: "Senior Software Engineer", company: "D", postedAt: "2026-06-01T00:00:00Z" });
    expect(pickSimilarJobs(current, [older, newer]).map((j) => j.id)).toEqual(["n2", "o"]);
  });

  it("caps the list", () => {
    const pool = Array.from({ length: 12 }, (_, i) =>
      job({ id: `j${i}`, title: "Software Engineer", company: `Co${i}` }));
    expect(pickSimilarJobs(current, pool).length).toBe(5);
    expect(pickSimilarJobs(current, pool, { limit: 2 }).length).toBe(2);
  });

  it("returns nothing for an empty pool rather than throwing", () => {
    expect(pickSimilarJobs(current, [])).toEqual([]);
  });
});

describe("level words alone never make two roles similar", () => {
  const meta = { industry: "Fintech", workModel: "hybrid", employmentType: "full_time" };
  const role = (id: string, title: string) => job({ id, title, company: `Co ${id}`, ...meta });
  const current = role("cur", "Senior AI Engineer");

  it("drops the unrelated senior titles seen on a live Senior AI Engineer page", () => {
    const pool = [
      role("1", "Senior Director, Commercial Finance"),
      role("2", "Senior Director, Revenue Strategy & Operations"),
      role("3", "Senior Business Systems Analyst - Oracle Fusion Financials"),
    ];
    for (const candidate of pool) expect(scoreSimilarity(current, candidate)).toBe(0);
    expect(pickSimilarJobs(current, pool)).toEqual([]);
  });

  it("still admits roles that share a role word, at any level", () => {
    const pool = [role("1", "AI Engineer"), role("2", "Staff Data Engineer")];
    expect(pickSimilarJobs(current, pool).map((j) => j.id)).toEqual(["1", "2"]);
  });

  it("lets a shared level order roles the role words already admitted", () => {
    // The newer posting would win a tie, so the senior one must outscore it.
    const plain = { ...role("plain", "AI Engineer"), postedAt: "2026-06-01T00:00:00Z" };
    const senior = { ...role("senior", "Senior AI Engineer"), postedAt: "2026-01-01T00:00:00Z" };
    expect(pickSimilarJobs(current, [plain, senior]).map((j) => j.id)).toEqual(["senior", "plain"]);
  });

  it("ranks a shared role word above a shared level", () => {
    const pool = [role("level", "Senior Platform Engineer"), role("domain", "AI Research Engineer")];
    expect(pickSimilarJobs(current, pool).map((j) => j.id)).toEqual(["domain", "level"]);
  });

  it.each([
    ["Director, Finance", "Director, Marketing"],
    ["Vice President, Sales", "Vice President, Engineering"],
    ["Engineering Intern", "Finance Intern"],
    ["Associate Product Manager", "Associate Attorney"],
    ["Lead Designer", "Lead Accountant"],
  ])("rejects %s against %s", (a, b) => {
    expect(scoreSimilarity(role("a", a), role("b", b))).toBe(0);
  });

  it.each([
    // "manager" is the role noun, not a level.
    ["Product Manager", "Senior Product Manager"],
    ["Product Manager", "Program Manager"],
    // "associate" is the role when it does not open the title.
    ["Sales Associate", "Retail Associate"],
  ])("admits %s against %s", (a, b) => {
    expect(scoreSimilarity(role("a", a), role("b", b))).toBeGreaterThan(0);
  });

  it("admits nothing for a title made only of level words, so the card hides", () => {
    expect(pickSimilarJobs(role("a", "Chief of Staff"), [role("b", "Chief of Staff")])).toEqual([]);
  });
});

describe("similarityReason", () => {
  it("states facts about the posting and never a match claim", () => {
    const row = job({ id: "a", title: "x", company: "y", location: "Remote (US)", workModel: "remote", employmentType: "full_time" });
    const text = similarityReason(row, {
      workModel: () => "Remote",
      employmentType: () => "Full-time",
    });
    expect(text).toBe("Remote (US) · Remote · Full-time");
    // Rule 2: the reader has uploaded nothing, so no percentage may appear.
    expect(text).not.toMatch(/%|match|fit/i);
  });

  it("is empty when the posting states nothing, rather than a run of separators", () => {
    expect(similarityReason(job({ id: "a", title: "x", company: "y" }))).toBe("");
  });
});

describe("MIN_SIMILAR", () => {
  it("is above one, because a heading over a single link reads as broken", () => {
    expect(MIN_SIMILAR).toBeGreaterThan(1);
  });
});
