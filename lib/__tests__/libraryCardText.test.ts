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
