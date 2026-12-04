import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  analysisSubtitle,
  analysisTitle,
  displayFilename,
  tailoredCardText,
  topIssueLabels,
} from "@/lib/libraryCardText";

/**
 * The Library's cards, as found on 2026-12-04: every analyzed card titled by
 * the raw résumé header (name | phone | email) with the fixed subtitle
 * "Resume analysis" and NO issues (the list query never loaded `result`, the
 * card read issues from it), and tailored cards titled "—" whenever the run
 * had no company. Recent scans were there but unrecognisable.
 */

describe("card text", () => {
  it("titles an analysis by the name, not the contact line", () => {
    expect(analysisTitle("Jane Doe | +1 555 010 0000 | jane@example.com")).toBe("Jane Doe");
    expect(analysisTitle("Jane Doe")).toBe("Jane Doe");
    expect(analysisTitle("")).toBe("Analyzed résumé");
    expect(analysisTitle(" | +1 555")).toBe("| +1 555");
  });

  it("shows the uploaded filename, but not the API's generated one", () => {
    expect(displayFilename("analyze-a3544885-321e-4114-8a58-25afcee8ee30.pdf")).toBeNull();
    expect(displayFilename("Jane_Doe_Resume.pdf")).toBe("Jane_Doe_Resume.pdf");
    expect(displayFilename("  ")).toBeNull();
    expect(analysisSubtitle("Optimized resume from Jobs")).toBe("Optimized resume from Jobs");
    expect(analysisSubtitle("analyze-a3544885-321e-4114-8a58-25afcee8ee30.pdf")).toBe("Resume analysis");
    expect(analysisSubtitle(null)).toBe("Resume analysis");
  });

  it("titles a tailored card by the job when the company is a placeholder", () => {
    expect(tailoredCardText("Google", "AI Search Engineer")).toEqual({ title: "Google", subtitle: "AI Search Engineer" });
    expect(tailoredCardText("—", "AI Search Product Engineer")).toEqual({ title: "AI Search Product Engineer", subtitle: "Tailored résumé" });
    expect(tailoredCardText("Google", "—")).toEqual({ title: "Google", subtitle: "Generated for a job" });
    expect(tailoredCardText("—", "—")).toEqual({ title: "Tailored résumé", subtitle: "Generated for a job" });
    expect(tailoredCardText("", null)).toEqual({ title: "Tailored résumé", subtitle: "Generated for a job" });
  });

  it("reads issue lines from strings or issue objects", () => {
    expect(topIssueLabels([{ issue: "No metrics" }, "Too long", { title: "Weak summary" }, {}, { issue: "x" }], 3))
      .toEqual(["No metrics", "Too long", "Weak summary"]);
    expect(topIssueLabels(null)).toEqual([]);
    expect(topIssueLabels("not a list")).toEqual([]);
  });
});

/* ── fetchLibraryItems, mocked at the supabase-js boundary ─────────────── */

vi.mock("@supabase/supabase-js", () => ({ createClient: vi.fn() }));
import { createClient } from "@supabase/supabase-js";

const selects: Record<string, string> = {};
const tableData: Record<string, unknown[]> = {};

function builder(table: string) {
  const b: Record<string, unknown> = {};
  for (const m of ["eq", "order", "limit", "is", "neq"]) b[m] = () => b;
  b.select = (cols: string) => {
    selects[table] = cols;
    return b;
  };
  b.then = (resolve: (r: unknown) => unknown) => resolve({ data: tableData[table] ?? [], error: null });
  return b;
}

const fakeClient = {
  auth: { getSession: async () => ({ data: { session: { user: { id: "u1" } } } }) },
  from: (table: string) => builder(table),
};

process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.supabase.co";
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "pk-test";

import { fetchLibraryItems } from "@/lib/supabase";

beforeEach(() => {
  vi.mocked(createClient).mockReturnValue(fakeClient as never);
  for (const k of Object.keys(selects)) delete selects[k];
  tableData.resumes = [
    { id: "r1", folder: "tailor_match_co_role_74467616", company: "—", role: "AI Search Product Engineer", score: 42, created_at: "2026-12-02T04:38:53Z" },
  ];
  tableData.resume_analyses = [
    {
      id: "a1",
      label: "Jane Doe | +1 555 010 0000 | jane@example.com",
      score: 56,
      created_at: "2026-12-02T03:07:55Z",
      source_filename: "analyze-a3544885-321e-4114-8a58-25afcee8ee30.pdf",
      top_issues: [{ issue: "No metrics in experience bullets" }, "Summary is generic"],
    },
  ];
});

describe("fetchLibraryItems", () => {
  it("loads issue lines with the list and builds readable cards", async () => {
    const items = await fetchLibraryItems();

    // The list query projects topIssues out of the result blob (light), so
    // the card can show them without fetching `result`.
    expect(selects.resume_analyses).toContain("top_issues:result->topIssues");
    expect(selects.resume_analyses).not.toMatch(/(^|,\s*)result(,|$)/);

    const analyzed = items.find(i => i.kind === "analyzed");
    expect(analyzed).toMatchObject({ title: "Jane Doe", subtitle: "Resume analysis" });
    expect(analyzed?.kind === "analyzed" && analyzed.analysis.topIssues)
      .toEqual(["No metrics in experience bullets", "Summary is generic"]);

    const tailored = items.find(i => i.kind === "tailored");
    expect(tailored).toMatchObject({ title: "AI Search Product Engineer", subtitle: "Tailored résumé" });

    // Newest first.
    expect(items.map(i => i.id)).toEqual(["r1", "a1"]);
  });
});

/* ── one job, one card ─────────────────────────────────────────────────── */

import { groupTailoredRuns, jobHeadline, previewLines } from "@/lib/libraryCardText";

describe("groupTailoredRuns", () => {
  const JD = "AI Search Product Engineer\n\nBuild LLM search.";
  it("folds runs of the same job description into one, newest first", () => {
    const groups = groupTailoredRuns([
      { folder: "a", job_description: JD, created_at: "2026-12-02T04:38:53Z" },
      { folder: "b", job_description: "  ai search product engineer build llm search. ", created_at: "2026-12-03T08:24:22Z" },
      { folder: "c", job_description: "Data Engineer", created_at: "2026-11-27T02:45:40Z" },
      { folder: "d", job_description: JD, created_at: "2026-12-02T04:41:10Z" },
      { folder: "e", job_description: null, created_at: "2026-12-04T00:00:00Z" },
      { folder: "f", job_description: "", created_at: "2026-12-04T00:00:01Z" },
    ]);
    expect(groups.map(g => g.latest.folder)).toEqual(["f", "e", "b", "c"]);
    expect(groups[2].runs.map(r => r.folder)).toEqual(["b", "d", "a"]);
    // Runs without a job description are never merged with each other.
    expect(groups[0].runs).toHaveLength(1);
    expect(groups[1].runs).toHaveLength(1);
  });

  it("names the job for the panel's Job row", () => {
    expect(jobHeadline("Google", "AI Search Engineer")).toBe("AI Search Engineer · Google");
    expect(jobHeadline("—", "AI Search Engineer")).toBe("AI Search Engineer");
    expect(jobHeadline("Google", "—")).toBe("Google");
    expect(jobHeadline("—", "")).toBe("—");
  });

  it("previews non-empty lines", () => {
    expect(previewLines("Jane Doe\n\n  Engineer  \n\nSkills", 2)).toEqual(["Jane Doe", "Engineer"]);
    expect(previewLines(null)).toEqual([]);
  });
});

describe("fetchLibraryItems groups tailored runs", () => {
  it("shows one card per job, the newest run, with every run attached", async () => {
    const JD = "AI Search / LLM Product Engineer — build search.";
    tableData.resumes = [
      { id: "r3", folder: "tailor_match_Google_AISearch", company: "Google", role: "AI Search / LLM Product Engineer", score: 42, job_description: JD, created_at: "2026-12-03T08:24:22Z" },
      { id: "r2", folder: "tailor_match_Google_role_74467616", company: "Google", role: "AI Search / LLM Product Engineer", score: 42, job_description: JD, created_at: "2026-12-02T04:41:10Z" },
      { id: "r1", folder: "tailor_match_co_role_74467616", company: "—", role: "AI Search Product Engineer", score: 42, job_description: JD, created_at: "2026-12-02T04:38:53Z" },
    ];
    tableData.resume_analyses = [];
    const items = await fetchLibraryItems();
    const tailored = items.filter(i => i.kind === "tailored");
    expect(tailored).toHaveLength(1);
    expect(tailored[0]).toMatchObject({ id: "r3", title: "Google", subtitle: "AI Search / LLM Product Engineer · 3 scans" });
    expect(tailored[0].kind === "tailored" && tailored[0].runs?.map(r => r.id)).toEqual(["r3", "r2", "r1"]);
  });
});

/* ── Cards and run rows that said nothing (2026-12-04) ───────────────────── */

import { jobDescriptionLabel, resumeRunLabel } from "@/lib/libraryCardText";

describe("job name from the description", () => {
  it("uses the first line, or a posting URL's host", () => {
    expect(jobDescriptionLabel("\n  Staff ML Engineer, Search\nWe build...")).toBe("Staff ML Engineer, Search");
    expect(jobDescriptionLabel("https://www.careers.example.com/jobs/123\nRole")).toBe("careers.example.com");
    expect(jobDescriptionLabel("x".repeat(80), 20)).toHaveLength(20);
    expect(jobDescriptionLabel(null)).toBe("");
  });

  it("titles a run that saved no company or role by its job", () => {
    expect(tailoredCardText("—", "—", "Staff ML Engineer, Search\nWe build..."))
      .toEqual({ title: "Staff ML Engineer, Search", subtitle: "Tailored résumé" });
    expect(tailoredCardText("—", "—", "")).toEqual({ title: "Tailored résumé", subtitle: "Generated for a job" });
    expect(jobHeadline("—", "—", "Staff ML Engineer\n...")).toBe("Staff ML Engineer");
  });
});

describe("telling runs' résumés apart", () => {
  it("prefers the headline, else the first non-contact line after the name", () => {
    expect(resumeRunLabel({ structured: { headline: "AI Platform Engineer" }, profile: "Jane Doe\nOther" }))
      .toBe("AI Platform Engineer");
    expect(resumeRunLabel({
      profile: "Jane Doe\njane@example.com | (555) 010-0000\nlinkedin.com/in/jane\nSenior Fullstack Developer",
    })).toBe("Senior Fullstack Developer");
    expect(resumeRunLabel({ profile: "Jane Doe" })).toBe("");
    expect(resumeRunLabel(null)).toBe("");
  });
});
