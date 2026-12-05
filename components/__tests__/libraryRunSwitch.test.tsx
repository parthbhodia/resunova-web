/**
 * "Scans of this job" rows open that run.
 *
 * Runs of one job are folded under one card; the panel lists every run and
 * each row must switch the panel to that run (its résumé, score, verdict).
 */
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ResumeRecord } from "@/lib/types";

const nav = vi.hoisted(() => ({ params: new URLSearchParams("view=library&resume=f3"), push: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: (href: string) => {
      nav.push(href);
      nav.params = new URLSearchParams(href.split("?")[1] ?? "");
    },
    replace: vi.fn(),
  }),
  useSearchParams: () => nav.params,
  usePathname: () => "/",
}));
vi.mock("@/components/ResumePublicLinkSettings", () => ({ default: () => null }));

function run(folder: string, created_at: string, profile: string, verdict: string): ResumeRecord {
  return {
    id: folder, folder, company: "Google", role: "AI Search Engineer", model_used: "m",
    tex_path: null, pdf_url: null, score: 42, verdict,
    job_description: "Build LLM search.", resume_doc: { profile }, created_at,
  };
}
const runs = [
  run("f3", "2026-12-03T08:24:22Z", "Pat Lee\npat@example.com | (555) 010-0000\nSenior Fullstack Developer", "Verdict three"),
  run("f2", "2026-12-02T04:41:10Z", "Pat Lee\nAI Platform Engineer", "Verdict two"),
];

vi.mock("@/lib/supabase", async (orig) => {
  const actual = await orig<typeof import("@/lib/supabase")>();
  return {
    ...actual,
    getSupabaseClient: () => ({
      auth: {
        getSession: async () => ({ data: { session: { user: { id: "u1" } } } }),
        getUser: async () => ({ data: { user: { id: "u1" } } }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      },
    }),
    fetchLibraryItems: async () => [actual.tailoredItem(runs[0], runs)],
  };
});

import ResumeLibrary from "@/components/ResumeLibrary";

describe("switching runs of one job", () => {
  it("opens the clicked run in the panel", async () => {
    const view = render(<ResumeLibrary />);
    expect(await screen.findByText("Verdict three")).toBeTruthy();
    // Each row names its résumé by the line after the shared name.
    expect(screen.getByRole("button", { name: /Senior Fullstack Developer.*Viewing/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /AI Platform Engineer.*Open/ })).toBeTruthy();
    // The card shows the résumé text instead of "No PDF yet".
    expect(screen.getByTestId("library-card-text-thumb").textContent).toContain("Senior Fullstack Developer");
    fireEvent.click(screen.getByRole("button", { name: /AI Platform Engineer/ }));
    expect(nav.push).toHaveBeenCalledWith("/?view=library&resume=f2");
    await act(async () => { view.rerender(<ResumeLibrary />); });
    expect(await screen.findByText("Verdict two")).toBeTruthy();
    expect(screen.getByRole("button", { name: /AI Platform Engineer/ }).getAttribute("aria-current")).toBe("true");
  });
});
