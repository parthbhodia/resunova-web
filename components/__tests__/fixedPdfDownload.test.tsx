/**
 * "Download fixed PDF": the Library could only hand back the ORIGINAL upload,
 * so a résumé fixed in Analyze could not be downloaded from the Library, and
 * a saved version (no upload of its own) failed with "No PDF is stored".
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, waitFor } from "@testing-library/react";
import {
  analysisDownloadKind,
  fixedDownloadHref,
  useFixedPdfDownloadRequest,
} from "@/lib/fixedPdfDownload";
import { hasPersistedEdits } from "@/store/resumeAnalyzeStore";

const { exportPdf } = vi.hoisted(() => ({ exportPdf: vi.fn() }));
vi.mock("@/hooks/useHtmlPdfExport", () => ({
  useHtmlPdfExport: () => ({ exportPdf, exporting: false, error: null }),
}));

import AnnotatedResumePanel from "@/components/AnnotatedResumePanel";

describe("which download the Library offers", () => {
  it("offers the fixed résumé when there is something fixed, else the original", () => {
    const k = analysisDownloadKind;
    expect(k({ hasBrowserEdits: false, isSavedVersion: false, hasOriginalPdf: true })).toBe("original");
    expect(k({ hasBrowserEdits: true, isSavedVersion: false, hasOriginalPdf: true })).toBe("fixed");
    expect(k({ hasBrowserEdits: false, isSavedVersion: true, hasOriginalPdf: false })).toBe("fixed");
    // No upload to give back (a Jobs-optimised résumé): render it instead.
    expect(k({ hasBrowserEdits: false, isSavedVersion: false, hasOriginalPdf: false })).toBe("fixed");
  });

  it("routes to Analyze with a one-time request", () => {
    expect(fixedDownloadHref("a b")).toBe("/?view=analyze&analysis=a%20b&download=fixed");
  });

  it("counts only real edits kept in this browser", () => {
    localStorage.clear();
    expect(hasPersistedEdits("a1")).toBe(false);
    localStorage.setItem("rn_az_edit_v2_a1", JSON.stringify({ version: 2, lineOverrides: {}, rewriteEdits: {}, acceptedBullets: {} }));
    expect(hasPersistedEdits("a1")).toBe(false);
    localStorage.setItem("rn_az_edit_v2_a1", JSON.stringify({ version: 2, lineOverrides: { 0: "Cut p95 latency 40%" }, rewriteEdits: {}, acceptedBullets: {} }));
    expect(hasPersistedEdits("a1")).toBe(true);
    localStorage.setItem("rn_az_edit_v2_a2", JSON.stringify({ version: 2, lineOverrides: {}, rewriteEdits: {}, acceptedBullets: {}, summaryOverride: "New summary" }));
    expect(hasPersistedEdits("a2")).toBe(true);
  });
});

describe("Analyze preview honours the request", () => {
  beforeEach(() => {
    exportPdf.mockReset();
    useFixedPdfDownloadRequest.getState().clear();
    sessionStorage.clear();
  });

  const props = {
    presentationOnly: true as const,
    sectionFeedback: [] as [],
    activeCategory: null,
    rewriteEdits: {} as Record<number, string>,
    patchBulletRewrite: () => {},
    patchPreviewLine: () => {},
    extractedText: "Alex Rivera\nBuilt a backend that scores résumés.",
    resumeHeader: ["Alex Rivera"],
    bulletAnalysis: [{ originalBullet: "Built a backend that scores résumés.", score: 62, issues: [], improvedBullet: "" }],
    previewLineOverrides: {},
    selectedBulletIndex: null,
  };

  it("exports once, without highlights, and clears the request", async () => {
    // The person's own toggle is ON; the downloaded file must still be clean.
    sessionStorage.setItem("rn_preview_highlights", "1");
    useFixedPdfDownloadRequest.getState().request();
    const view = render(<AnnotatedResumePanel {...props} />);
    await waitFor(() => expect(exportPdf).toHaveBeenCalledTimes(1));
    expect(exportPdf.mock.calls[0][2]).toEqual({ surface: "analyze", highlightsEnabled: false });
    expect(useFixedPdfDownloadRequest.getState().pending).toBe(false);
    view.rerender(<AnnotatedResumePanel {...props} extractedText={`${props.extractedText}\n`} />);
    await new Promise(r => setTimeout(r, 30));
    expect(exportPdf).toHaveBeenCalledTimes(1);
  });

  it("does nothing without a request", async () => {
    render(<AnnotatedResumePanel {...props} />);
    await new Promise(r => setTimeout(r, 30));
    expect(exportPdf).not.toHaveBeenCalled();
  });
});
