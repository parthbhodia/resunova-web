import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { titleTermsForSearch, ROLE_SUGGESTIONS } from "@/lib/jobsTaxonomy";
import { activeFilterNames, emptyCardCopy, outsideFiltersNote } from "@/lib/jobsEmptyState";

describe("titleTermsForSearch", () => {
  it("searches the whole fashion role for a phrase no title holds", () => {
    // Field case: "fashion designer" is in no active US title; its role's other titles find dozens.
    const terms = titleTermsForSearch("Fashion Designer");
    expect(terms).toContain("apparel designer");
    expect(terms).toContain("fashion designer");
  });

  it("searches a role's title words when its name is typed", () => {
    const fashion = ROLE_SUGGESTIONS.find((r) => r.label.startsWith("Fashion"))!;
    expect(titleTermsForSearch(fashion.label)).toEqual(fashion.titleTerms.filter((t) => t.length >= 3));
  });

  it("searches anything else exactly as typed", () => {
    expect(titleTermsForSearch("  Underwater Welder ")).toEqual(["Underwater Welder"]);
  });

  it("does not widen a search that only contains a role word", () => {
    expect(titleTermsForSearch("senior fashion designer")).toEqual(["senior fashion designer"]);
  });

  it("never sends a word short enough to match inside others", () => {
    for (const r of ROLE_SUGGESTIONS) {
      for (const t of titleTermsForSearch(r.label)) expect(t.trim().length).toBeGreaterThanOrEqual(3);
    }
  });

  it("sends nothing for an empty search", () => {
    expect(titleTermsForSearch("   ")).toEqual([]);
  });
});

describe("empty results say which filters are on", () => {
  const names = activeFilterNames({ experience: ["Senior"], workModels: ["Remote"], more: 2 });

  it("names the filters as the page shows them", () => {
    expect(names).toEqual(["Experience: Senior", "Remote", "2 more filters"]);
    expect(activeFilterNames({})).toEqual([]);
  });

  it("says it is showing results outside the filters, and which", () => {
    const note = outsideFiltersNote("fashion designer", ["Experience: Senior"]);
    expect(note).toContain("Experience: Senior");
    expect(note).toContain("outside your filters");
    expect(note).toContain("“fashion designer”");
  });

  it("does not blame the posting date when the search itself finds nothing", () => {
    const copy = emptyCardCopy("fashion designer", ["Experience: Senior"]);
    expect(copy.title).toContain("“fashion designer”");
    expect(copy.body).toContain("Experience: Senior");
    expect(`${copy.title} ${copy.body}`).not.toMatch(/posting-age|window/i);
  });

  it("points at the filters when there is no search", () => {
    expect(emptyCardCopy("", ["Experience: Senior", "Remote"]).body).toBe("Try turning off Experience: Senior and Remote.");
  });
});

describe("the jobs feed uses them", () => {
  const src = readFileSync(path.join(__dirname, "../../components/JobsFeed.tsx"), "utf8");

  it("sends every title search through the role expansion", () => {
    expect(src).not.toMatch(/params\.set\("title_any", debouncedSearch\)/);
    expect(src.match(/params\.set\("title_any", titleTermsForSearch\(debouncedSearch\)\.join\("\|"\)\)/g)?.length).toBe(3);
  });

  it("shows the filter-aware wording, not the old date hint", () => {
    expect(src).toContain("emptyCardCopy(debouncedSearch, filterNames)");
    expect(src).toContain("outsideFiltersNote(debouncedSearch, filterNames)");
    expect(src).not.toContain("Try a wider posting-age filter above");
  });
});
