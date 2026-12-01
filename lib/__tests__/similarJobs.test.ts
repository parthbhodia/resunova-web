import { describe, expect, it } from "vitest";
import { MAX_SIMILAR, MIN_SIMILAR, similarityReason } from "@/lib/similarJobs";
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

describe("similarityReason", () => {
  it("states facts about the posting and never a match claim", () => {
    const row = job({ id: "a", title: "x", company: "y", location: "Remote (US)", workModel: "remote", employmentType: "full_time" });
    const text = similarityReason(row, {
      workModel: () => "Remote",
      employmentType: () => "Full-time",
    });
    expect(text).toBe("Remote (US) · Remote · Full-time");
    // Rule 1: the reader has uploaded nothing, so no percentage may appear.
    expect(text).not.toMatch(/%|match|fit/i);
  });

  it("is empty when the posting states nothing, rather than a run of separators", () => {
    expect(similarityReason(job({ id: "a", title: "x", company: "y" }))).toBe("");
  });
});

describe("MIN_SIMILAR / MAX_SIMILAR", () => {
  it("is above one, because a heading over a single link reads as broken", () => {
    expect(MIN_SIMILAR).toBeGreaterThan(1);
  });

  it("keeps the card to a handful of rows", () => {
    expect(MAX_SIMILAR).toBe(5);
  });
});
