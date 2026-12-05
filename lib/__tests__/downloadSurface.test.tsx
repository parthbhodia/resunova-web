/**
 * Every PDF download reports which screen it came from, so the download count
 * can be split by Analyze, Tailor, Template Builder and the rest. Before this
 * all six sent the same `kind` and could not be told apart.
 */
import { renderHook, act } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { apiFetch } = vi.hoisted(() => ({ apiFetch: vi.fn() }));
vi.mock("@/lib/apiClient", () => ({ apiFetch }));
vi.mock("@/lib/saveBlobDownload", () => ({ saveBlobAsDownload: vi.fn() }));

import { useHtmlPdfExport } from "@/hooks/useHtmlPdfExport";

describe("download events", () => {
  const gtag = vi.fn();
  afterEach(() => { gtag.mockClear(); apiFetch.mockReset(); });

  it("carries the surface and the template once a PDF came back", async () => {
    (window as unknown as { gtag: unknown }).gtag = gtag;
    apiFetch.mockResolvedValue({ ok: true, status: 200, blob: async () => new Blob(["%PDF"]) });
    const { result } = renderHook(() => useHtmlPdfExport());
    const el = document.createElement("div");
    await act(() => result.current.exportPdf(el, "a.pdf", { surface: "template_builder", template: "modern" }));
    expect(gtag).toHaveBeenCalledWith("event", "download", expect.objectContaining({
      kind: "resume_pdf", surface: "template_builder", template: "modern",
    }));
  });

  it("reports nothing when the export failed", async () => {
    (window as unknown as { gtag: unknown }).gtag = gtag;
    apiFetch.mockResolvedValue(new Response(JSON.stringify({ error: "x" }), { status: 500 }));
    const { result } = renderHook(() => useHtmlPdfExport());
    await act(() => result.current.exportPdf(document.createElement("div"), "a.pdf", { surface: "analyze" }));
    expect(gtag).not.toHaveBeenCalled();
  });
});
