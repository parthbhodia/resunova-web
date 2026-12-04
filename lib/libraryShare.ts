import { displayPdfUrlForResume } from "@/lib/displayResumePdfUrl";
import type { LibraryItem } from "@/lib/supabase";

export interface ShareTarget {
  /** Path segment for `POST /api/share/{folder}`. */
  folder: string;
  /** The hosted PDF, or null when the API has to render one from the page. */
  pdfUrl: string | null;
  /**
   * True when the item has no hosted PDF: Share sends the item's page (see
   * `libraryShareHtml`) and the API renders, stores and shares that PDF.
   */
  render: boolean;
}

function hasText(value: unknown): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * What a public share link for a library item points at, or null when there
 * is nothing to show. Every card can be shared: one with a hosted PDF shares
 * that PDF, and one without (a tailored run that only scored a match, a scan
 * of a résumé that was never uploaded as a file, a builder draft, a cover
 * letter) is rendered to a PDF when Share is pressed.
 *
 * The folder names the item for the API, which checks the caller owns it:
 * a tailored run by its folder, the others as `<kind>-<uuid>`.
 */
export function shareTargetFor(item: LibraryItem): ShareTarget | null {
  if (item.kind === "analyzed") {
    const folder = `analyze-${item.id}`;
    const stored = item.analysis.result && typeof item.analysis.result === "object"
      ? (item.analysis.result as Record<string, unknown>).sourcePdfUrl
      : null;
    const pdf = (item.analysis.sourcePdfUrl ?? (typeof stored === "string" ? stored : ""))?.trim();
    // The scan's résumé is in its result blob, which Share loads on demand.
    return pdf ? { folder, pdfUrl: pdf, render: false } : { folder, pdfUrl: null, render: true };
  }
  if (item.kind === "tailored") {
    const folder = item.record.folder;
    const pdf = displayPdfUrlForResume(item.record);
    if (pdf) return { folder, pdfUrl: pdf, render: false };
    const doc = item.record.resume_doc ?? {};
    const renderable = hasText(doc.profile) || (doc.structured != null && typeof doc.structured === "object");
    return renderable ? { folder, pdfUrl: null, render: true } : null;
  }
  if (item.kind === "builder") {
    return item.builder.data ? { folder: `builder-${item.id}`, pdfUrl: null, render: true } : null;
  }
  if (item.kind === "cover_letter") {
    return item.coverLetter.data ? { folder: `cover-${item.id}`, pdfUrl: null, render: true } : null;
  }
  return null;
}
