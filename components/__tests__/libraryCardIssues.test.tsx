/**
 * An analyzed card shows its top issues from the LIST row.
 *
 * The list query never loads `result` (it is the heavy blob, fetched on
 * open), but the card read issues from it, so every analyzed card in the
 * Library rendered without the "what to fix" lines it was built to show.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { LibraryItem } from "@/lib/supabase";

const { mockItems } = vi.hoisted(() => ({ mockItems: vi.fn() }));

vi.mock("@/lib/supabase", () => ({
  getSupabaseClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: { user: { id: "u1" } } } }),
      getUser: async () => ({ data: { user: { id: "u1" } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
  }),
  fetchLibraryItems: mockItems,
  deleteBuilderResume: vi.fn(),
  tailoredItem: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/",
}));

import ResumeLibrary from "@/components/ResumeLibrary";

const analyzed: LibraryItem = {
  kind: "analyzed",
  key: "analyzed:a1",
  id: "a1",
  title: "Jane Doe",
  subtitle: "Jane_Doe_Resume.pdf",
  score: 56,
  createdAt: "2026-12-02T03:07:55Z",
  isDefault: false,
  analysis: {
    id: "a1",
    label: "Jane Doe | +1 555 010 0000",
    score: 56,
    createdAt: "2026-12-02T03:07:55Z",
    sourceFilename: "Jane_Doe_Resume.pdf",
    topIssues: ["No metrics in experience bullets", "Summary is generic"],
    result: null,
  },
};

beforeEach(() => {
  mockItems.mockResolvedValue([analyzed]);
});

describe("Library analyzed card", () => {
  it("renders the name, the file and the top issues without loading result", async () => {
    render(<ResumeLibrary />);
    expect((await screen.findAllByText("Jane Doe")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Jane_Doe_Resume.pdf").length).toBeGreaterThan(0);
    expect(screen.getAllByText("No metrics in experience bullets").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Summary is generic").length).toBeGreaterThan(0);
  });
});

/* ── tailored detail panel ─────────────────────────────────────────────── */

import { fireEvent } from "@testing-library/react";
import LibraryResumeDetailPanel from "@/components/LibraryResumeDetailPanel";
import type { ResumeRecord } from "@/lib/types";

vi.mock("@/components/ResumePublicLinkSettings", () => ({ default: () => null }));

function run(folder: string, created_at: string, profile: string): ResumeRecord {
  return {
    id: folder, folder, company: "Google", role: "AI Search Engineer", model_used: "m",
    tex_path: null, pdf_url: null, score: 42, verdict: "Strong backend, thin on LLM evals.",
    job_description: "Be prepared to discuss your knowledge and use of AI tools.\nBuild LLM search.",
    resume_doc: { profile }, created_at,
  };
}

describe("tailored detail panel", () => {
  const runs = [
    run("f3", "2026-12-03T08:24:22Z", "Jane Doe\nSenior Engineer\nBuilt search ranking"),
    run("f2", "2026-12-02T04:41:10Z", "Jane Doe\njane@example.com | (555) 010-0000\nStaff Engineer"),
  ];
  const item: LibraryItem = {
    kind: "tailored", key: "tailored:f3", id: "f3", title: "Google", subtitle: "AI Search Engineer · 2 scans",
    score: 42, createdAt: runs[0].created_at, isDefault: false, record: runs[0], runs,
  };
  const noop = () => {};

  it("shows the job, the résumé that was scored, the JD, and every run", () => {
    const onSelectRun = vi.fn();
    render(
      <LibraryResumeDetailPanel
        item={item} loading={false} notFound={false} onClose={noop} onTailorNewJob={noop}
        onOpenAnalysis={noop} onExportPdf={noop} onTailorAnalysis={noop} onEditInTemplateBuilder={noop}
        onOpenInBuilder={noop} onDeleteBuilder={noop} onSelectRun={onSelectRun}
      />,
    );
    // "Job posted" used to show the JD's first sentence; it is the job now.
    expect(screen.queryByText("Job posted")).toBeNull();
    expect(screen.getAllByText("AI Search Engineer · Google").length).toBeGreaterThan(0);
    // No template row when the run had no template.
    expect(screen.queryByText("Template")).toBeNull();
    // The résumé text stands in for the missing PDF.
    expect(screen.getByTestId("library-resume-text-preview").textContent).toContain("Built search ranking");
    expect(screen.getByText("Strong backend, thin on LLM evals.")).toBeTruthy();
    expect(screen.getByText(/Build LLM search\./)).toBeTruthy();
    expect(screen.getByText("Scans of this job (2)")).toBeTruthy();
    // Rows are told apart by the line after the shared name, contact lines skipped.
    fireEvent.click(screen.getByRole("button", { name: /Staff Engineer.*Open/ }));
    expect(onSelectRun).toHaveBeenCalledWith("f2");
  });
});
