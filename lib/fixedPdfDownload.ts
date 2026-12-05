/**
 * "Download fixed PDF" from the Library.
 *
 * A résumé's fixes are applied in Analyze and, until a version is saved,
 * live only in this browser (localStorage, keyed by the analysis id). The
 * Library used to offer only the ORIGINAL upload, so the fixed résumé could
 * not be downloaded from there, and a saved version (no upload of its own)
 * failed with "No PDF is stored". Analyze already restores those edits and
 * exports exactly its preview as a PDF; the Library now sends the person
 * there with a one-time request, and Analyze downloads once it is ready.
 */
import { create } from "zustand";

/** Query value Analyze reads once: `/?view=analyze&analysis=<id>&download=fixed`. */
export const FIXED_DOWNLOAD_PARAM = "download";
export const FIXED_DOWNLOAD_VALUE = "fixed";

export function fixedDownloadHref(analysisId: string): string {
  return `/?view=analyze&analysis=${encodeURIComponent(analysisId)}&${FIXED_DOWNLOAD_PARAM}=${FIXED_DOWNLOAD_VALUE}`;
}

/**
 * Which download a Library analysis offers. "fixed" when there is something
 * to fix into the file (edits in this browser, or the row is itself a saved
 * version) or when there is no original to give back; else the original.
 */
export function analysisDownloadKind(opts: {
  hasBrowserEdits: boolean;
  isSavedVersion: boolean;
  hasOriginalPdf: boolean;
}): "fixed" | "original" {
  if (opts.hasBrowserEdits || opts.isSavedVersion || !opts.hasOriginalPdf) return "fixed";
  return "original";
}

/** Analyze → preview: one pending export request, consumed by the preview. */
export const useFixedPdfDownloadRequest = create<{
  pending: boolean;
  request: () => void;
  clear: () => void;
}>((set) => ({
  pending: false,
  request: () => set({ pending: true }),
  clear: () => set({ pending: false }),
}));
