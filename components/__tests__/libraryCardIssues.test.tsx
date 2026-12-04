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
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
  }),
  fetchLibraryItems: mockItems,
  deleteBuilderResume: vi.fn(),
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
