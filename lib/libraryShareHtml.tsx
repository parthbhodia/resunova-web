"use client";

/**
 * The page a share link shows for a library item that has no hosted PDF.
 *
 * Share sends this HTML to `POST /api/share/{folder}`, and the API renders it
 * in the same guarded Chromium as a download, stores the PDF and links it.
 * Each item is drawn by the component its own editor draws it with (the
 * Template Builder preview, the cover letter preview), off screen, then
 * cleaned exactly like a download, so the shared PDF matches what Download
 * would have given.
 */

import type { ReactElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import ResumePreview from "@/components/TemplateBuilder/ResumePreview";
import { CoverLetterPreview } from "@/components/CoverLetterBuilder/CoverLetterPreview";
import { DEFAULT_CL_DATA, type CLData } from "@/components/CoverLetterBuilder/types";
import { coerceTemplateBuilderData } from "@/lib/coerceTemplateBuilderData";
import { previewLines } from "@/lib/libraryCardText";
import { mapStructuredResumeToTemplateData } from "@/lib/templateBuilderPrefill";
import { exportHtmlDocument } from "@/hooks/useHtmlPdfExport";
import { normalizeStructuredResume, type StructuredResume } from "@/store/resumeAnalyzeStore";
import { fetchAnalysisById, type LibraryItem } from "@/lib/supabase";

const noop = () => {};

function structuredPreview(structured: unknown): ReactElement | null {
  if (!structured || typeof structured !== "object") return null;
  const normalized = normalizeStructuredResume(structured as StructuredResume);
  return normalized ? <ResumePreview data={mapStructuredResumeToTemplateData(normalized)} /> : null;
}

/** A plain Letter page of the résumé's text, for a run saved as text only. */
function textPage(text: string): ReactElement | null {
  const lines = previewLines(text, 400);
  if (!lines.length) return null;
  return (
    <div
      style={{
        width: 816, minHeight: 1056, padding: "56px 64px", background: "#fff",
        color: "#0f172a", fontFamily: "Georgia, 'Times New Roman', serif", fontSize: 13, lineHeight: 1.5,
      }}
    >
      {lines.map((line, i) => (
        <p
          key={i}
          style={i === 0
            ? { fontSize: 22, fontWeight: 700, marginBottom: 6 }
            : { margin: "0 0 4px", whiteSpace: "pre-wrap" }}
        >
          {line}
        </p>
      ))}
    </div>
  );
}

function coverLetterData(raw: unknown): CLData | null {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as Partial<CLData>;
  return {
    recipient: { ...DEFAULT_CL_DATA.recipient, ...(d.recipient ?? {}) },
    author: { ...DEFAULT_CL_DATA.author, ...(d.author ?? {}) },
    content: { ...DEFAULT_CL_DATA.content, ...(d.content ?? {}) },
    customization: { ...DEFAULT_CL_DATA.customization, ...(d.customization ?? {}) },
  };
}

/** The element a share link shows for `item`, or null when it has nothing to draw. */
export async function sharePageFor(item: LibraryItem): Promise<ReactElement | null> {
  if (item.kind === "builder") {
    const data = coerceTemplateBuilderData(item.builder.data);
    return data ? <ResumePreview data={data} /> : null;
  }
  if (item.kind === "cover_letter") {
    const data = coverLetterData(item.coverLetter.data);
    return data ? <CoverLetterPreview data={data} onEditField={noop} isReadonly /> : null;
  }
  if (item.kind === "tailored") {
    const doc = item.record.resume_doc ?? {};
    return structuredPreview(doc.structured)
      ?? (typeof doc.profile === "string" ? textPage(doc.profile) : null);
  }
  // The list never loads a scan's result blob; its résumé lives there.
  const analysis = item.analysis.result ? item.analysis : await fetchAnalysisById(item.id);
  const result = (analysis?.result ?? null) as Record<string, unknown> | null;
  if (!result) return null;
  return structuredPreview(result.structuredResume ?? result.structured_resume)
    ?? (typeof result.extractedText === "string" ? textPage(result.extractedText) : null);
}

/**
 * Draw `element` off screen and return the export document for it. The node
 * is removed afterwards whether or not drawing succeeded.
 */
export function renderExportDocument(element: ReactElement): string {
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText = "position:fixed;left:-10000px;top:0;width:816px;pointer-events:none;";
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    flushSync(() => root.render(element));
    const page = host.firstElementChild as HTMLElement | null;
    if (!page) throw new Error("Nothing to share for this item.");
    return exportHtmlDocument(page, false);
  } finally {
    root.unmount();
    host.remove();
  }
}

/** The HTML a share link for `item` renders, for items with no hosted PDF. */
export async function shareHtmlFor(item: LibraryItem): Promise<string> {
  const element = await sharePageFor(item);
  if (!element) throw new Error("This item has nothing to share yet.");
  return renderExportDocument(element);
}
