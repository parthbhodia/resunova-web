/**
 * The page a share link shows for a card with no hosted PDF: drawn by the
 * card's own preview component, cleaned like a download, as one document.
 */
import { describe, expect, it, vi } from "vitest";
import type { LibraryItem } from "@/lib/supabase";
import type { ResumeRecord } from "@/lib/types";

const fetchAnalysisById = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase", () => ({ fetchAnalysisById }));

import { shareHtmlFor } from "@/lib/libraryShareHtml";

function tailored(resume_doc: Record<string, unknown>): LibraryItem {
  return {
    kind: "tailored", key: "tailored:f", id: "f", title: "Google", subtitle: "AI", score: 40,
    createdAt: "2026-12-03T00:00:00Z", isDefault: false,
    record: { folder: "f", tex_path: null, pdf_url: null, resume_doc } as ResumeRecord,
  } as LibraryItem;
}

const STRUCTURED = {
  full_name: "Jane Doe", headline: "AI Platform Engineer", location: "", email: "", phone: "",
  linkedin: "", github: "", summary: "Builds search.",
  experience: [{ company: "Acme", role: "Engineer", dates: "2020 – 2024", location: "", bullets: ["Shipped ranking"] }],
  education: [], projects: [], skills: [],
};

describe("share page for a card with no PDF", () => {
  it("is a whole document, cleaned for print, with no off-screen node left behind", async () => {
    const html = await shareHtmlFor(tailored({ profile: "Jane Doe\nSenior Fullstack Developer\nBuilt search" }));
    expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
    expect(html).toContain("@page { size: Letter");
    expect(html).toContain("--resume-paper-ink");
    expect(html).toContain("Senior Fullstack Developer");
    expect(document.body.children.length).toBe(0);
  });

  it("draws a tailored run's structured résumé with the builder preview", async () => {
    const html = await shareHtmlFor(tailored({ structured: STRUCTURED, profile: "ignored text" }));
    expect(html).toContain("Jane Doe");
    expect(html).toContain("Shipped ranking");
    expect(html).not.toContain("ignored text");
  });

  it("loads a scan's result, which the list never carries", async () => {
    fetchAnalysisById.mockResolvedValueOnce({ id: "a1", result: { structuredResume: STRUCTURED } });
    const item = {
      kind: "analyzed", id: "a1", analysis: { id: "a1", result: null, sourcePdfUrl: null },
    } as unknown as LibraryItem;
    const html = await shareHtmlFor(item);
    expect(fetchAnalysisById).toHaveBeenCalledWith("a1");
    expect(html).toContain("Jane Doe");
  });

  it("draws a cover letter with its own preview", async () => {
    const item = {
      kind: "cover_letter", id: "c1",
      coverLetter: { data: { author: { name: "Jane Doe" }, content: { openingParagraph: "I am writing about the role." } } },
    } as unknown as LibraryItem;
    const html = await shareHtmlFor(item);
    expect(html).toContain("I am writing about the role.");
  });

  it("refuses an item with nothing to draw", async () => {
    await expect(shareHtmlFor(tailored({}))).rejects.toThrow(/nothing to share/);
  });
});
