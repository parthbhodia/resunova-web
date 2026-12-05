"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import BulletImprovedEditor from "@/components/BulletImprovedEditor";
import { AIEnhanceButton } from "@/components/AIEnhanceButton";
import AnalyzeLiveResumeBody, {
  lineLooksLikeStandaloneSectionHeading,
  mergeResumeHeaderSources,
} from "@/components/AnalyzeLiveResumeBody";
import { highlightMetricSpans } from "@/lib/highlightResumeMetrics";
import {
  bulletBelongsToCategory,
  bulletMatchesAnalysisCategory,
  countBulletsInCategory,
  type CategoryAssignmentOptions,
} from "@/lib/analysisCategoryMatch";
import { useFixedPdfDownloadRequest } from "@/lib/fixedPdfDownload";
import { useHtmlPdfExport } from "@/hooks/useHtmlPdfExport";
import { PageBoundaryRule, usePageOverflow } from "@/components/canvas/PageBoundaryRule";

/** US Letter width at 96dpi: the width the exported PDF page actually has. */
const LETTER_WIDTH_PX = 816;
import type { ScoreEstimate } from "@/lib/analyzeScoreEstimate";
import type { StructuredBulletOp } from "@/lib/structuredBulletOps";
import { useResumeAnalyzeStore, type StructuredResume } from "@/store/resumeAnalyzeStore";
import { buildNameRoleExportFilename } from "@/lib/resumeFileName";

// Re-export for legacy imports from this file path
export { CATEGORY_ISSUE_KEYWORDS } from "@/lib/analysisCategoryMatch";

interface BulletItem {
  originalBullet: string;
  score: number;
  issues: string[];
  improvedBullet: string;
}

interface SectionItem {
  section: string;
  score: number;
  feedback: string;
}

interface Props {
  bulletAnalysis: BulletItem[];
  sectionFeedback: SectionItem[];
  activeCategory: string | null;
  /** Human label for activeCategory (e.g. "Readability") — used in preview badge copy. */
  activeCategoryLabel?: string;
  /** Per-bullet edited text for AI suggestions (key = index in bulletAnalysis). */
  rewriteEdits: Record<number, string>;
  /** Set edited text, or pass null to clear and show the model suggestion again. */
  patchBulletRewrite: (bulletIndex: number, value: string | null) => void;
  /** Replaces the scanned bullet shown in this column only (Analyze preview, not PDF). */
  previewLineOverrides: Record<number, string>;
  patchPreviewLine: (bulletIndex: number, value: string | null) => void;
  /** Bidirectional sync: visually emphasize this row */
  selectedBulletIndex?: number | null;
  /** Clicking a bullet syncs sidebar category */
  onBulletLinkedSelect?: (index: number) => void;
  /** Analyze: the professional-summary paragraph has issues — amber-highlight it + make it clickable. */
  summaryFlagged?: boolean;
  /** Clicking the flagged summary opens the Summary Rewrite fix. */
  onSummarySelect?: () => void;
  /** Tooltip on the flagged summary block. */
  summaryHint?: string;
  /** Applied summary rewrite — replaces the summary text in the preview + PDF. */
  summaryOverride?: string;
  /** Per-field edited text overrides, keyed by field path. */
  fieldOverrides?: Record<string, string>;
  /** Called when a field is edited inline. */
  onFieldEdit?: (path: string, text: string) => void;
  /** When true, generic fields render as inline-editable. */
  fieldsEditable?: boolean;
  /** Open Résumé Builder; optional `referenceFolder` selects LaTeX layout (see resumeTemplates). */
  onOpenBuilder?: (opts?: { referenceFolder?: string }) => void;
  builderReady?: boolean;
  builderOpening?: boolean;
  /** Full plain text from the PDF / TeX — same extract the analyzer used. */
  extractedText?: string | null;
  /** Structured resume for the Tailor flow — renders the preview from typed fields
   *  (Analyze reads this from the Zustand store instead). */
  structuredResume?: StructuredResume | null;
  /** Tailor sets this so its (possibly null) structuredResume prop is authoritative
   *  and a stale Analyze-store value can't leak into the Tailor preview. */
  structuredResumeAuthoritative?: boolean;
  /** When structured is missing/shell, allow AnalyzeLiveResumeBody to parse flat
   *  extractedText (BoostPanel + Tailor). Default off so Analyze stays structured-only. */
  flatTextFallback?: boolean;
  /** Name + contact lines from backend — guaranteed header fallback. */
  resumeHeader?: string[];
  /** Right column: résumé tint only; edits and rewrites stay in the work column. */
  presentationOnly?: boolean;
  /** Brief highlight on the mirrored bullet after an override syncs from the left. */
  pulseBulletIndex?: number | null;
  /** Shown when a saved analysis was restored (no upload on this session). */
  restoredResumeNoPdfHint?: boolean;
  /** Open Template Builder with structured prefill from this analysis. */
  onEditInTemplateBuilder?: () => void;
  /** When false, edit-in-builder stays visible but disabled (no structured resume). */
  editInBuilderEnabled?: boolean;
  /** Export accepted edits to DOCX. */
  onExportDocx?: () => void;
  /** When false, DOCX control stays visible but disabled (no structured resume yet). */
  exportDocxEnabled?: boolean;
  /** True while an export is in progress. */
  exportingResume?: boolean;
  /** Server-side export error (LaTeX / DOCX). */
  exportError?: string | null;
  /** JD keywords + quant targeting for category highlights. */
  categoryAssignmentOpts?: CategoryAssignmentOptions;
  /** Tailor gap-fix panel — purple highlight on targeted bullets. */
  tailorGapFixHighlights?: string[];
  /** Tailor gap-fix just applied — green flash on updated bullets. */
  tailorAppliedHighlights?: string[];
  /** Index-based gap targets (Analyze-style); preferred over string highlights. */
  gapFixTargetBulletIndices?: number[];
  /** Brief green flash on applied bullet indices after gap apply. */
  tailorAppliedBulletIndices?: ReadonlySet<number>;
  /** Which screen a Download PDF from this panel is reported as. */
  downloadSurface?: "analyze" | "tailor";
  /** Durable original→applied pairs so insert pills survive rescore. */
  appliedPillPairs?: readonly { original: string; applied: string }[];
  /** Found JD keywords to paint as inline pills in the résumé body. */
  keywordHighlightTerms?: readonly string[];
  /** Tailor keeps keyword coverage optional so live-edit highlights can remain on. */
  keywordHighlightsEnabled?: boolean;
  onKeywordHighlightsEnabledChange?: (enabled: boolean) => void;
  /** Target role for export filenames (Tailor JD title); falls back to structured experience. */
  exportRoleLabel?: string;
  /** Inline summary edit committed from the preview (Analyze routes this to summaryOverride). */
  onSummaryEdit?: (text: string) => void;
  /** Bullets the user hid (keyed by structured path) — dimmed in the preview, excluded from the PDF. */
  hiddenPaths?: Record<string, true>;
  /** Hide / show a bullet by structured path (adds the eye toggle). */
  onToggleBulletHidden?: (path: string) => void;
  /** Bullet-level structural ops (drag-reorder / add / delete) — pass-through
   *  to AnalyzeLiveResumeBody; parent owns the structured doc mutation. */
  onBulletOp?: (op: StructuredBulletOp) => void;
  /** The score before and after the applied fixes (null = nothing to show).
   *  `exact` when both were counted from the text; otherwise an estimate. */
  scoreEstimate?: ScoreEstimate | null;
}

/**
 * The score before and after the applied fixes.
 *
 * `exact`: both numbers were counted from the résumé text by the API, so the
 * second one is what a save stores. There is no "update" step to run: the
 * count is the score. Without `exact` the pair is the web's own projection,
 * shown only when the count could not be reached, and labelled as one.
 */
export function ScoreChangeChip({ estimate }: { estimate: ScoreEstimate }) {
  const exact = estimate.exact === true;
  const moved = estimate.projected - estimate.current;
  const title = exact
    ? "Counted from your résumé with these edits in it. This is the score saved with your edits; it uses no scan."
    : "An estimate from your applied fixes. The exact score could not be counted just now.";
  return (
    <span
      data-testid="score-change-chip"
      data-exact={exact ? "true" : "false"}
      aria-live="polite"
      title={title}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
        fontSize: 11,
        fontWeight: 700,
        padding: "6px 10px",
        borderRadius: 8,
        border: exact ? "1px solid var(--border-h)" : "1px dashed var(--border-h)",
        background: exact ? "var(--surface3)" : "transparent",
        color: moved > 0 ? "var(--green-ink, #047857)" : moved < 0 ? "var(--amber-ink, #b45309)" : "var(--text)",
        whiteSpace: "nowrap",
        flexShrink: 0,
        opacity: estimate.pending ? 0.6 : 1,
        fontVariantNumeric: "tabular-nums",
      }}
    >
      {exact
        ? `Score ${estimate.current} → ${estimate.projected}`
        : `Est. ${estimate.current} → ~${estimate.projected}`}
    </span>
  );
}

function scoreColor(score: number): string {
  if (score >= 80) return "var(--green)";
  if (score >= 60) return "#f59e0b";
  return "var(--red)";
}

function scoreBg(score: number): string {
  if (score >= 80) return "rgba(52,211,153,0.12)";
  if (score >= 60) return "rgba(245,158,11,0.12)";
  return "rgba(248,113,113,0.12)";
}

/** Stable empty list so a missing prop is not a new array on every render. */
const NO_BULLET_INDICES: number[] = [];

type MirrorTone = { bar: string; bg: string; shadow: string };

type MirrorBox = MirrorTone & {
  top: number;
  height: number;
  opacity: number;
};

function withMirrorHidden(prev: MirrorBox): MirrorBox {
  return prev.opacity === 0 ? prev : { ...prev, opacity: 0 };
}

function sameMirror(prev: MirrorBox, next: MirrorBox): boolean {
  return prev.top === next.top
    && prev.height === next.height
    && prev.opacity === next.opacity
    && prev.bar === next.bar
    && prev.bg === next.bg
    && prev.shadow === next.shadow;
}

/** Violet frame for a gap-fix target: the row is already tinted violet, and a
 *  score-tier tone would put a red "weak" frame around a bullet the user is
 *  simply working on. */
function mirrorGapFixStyles(): MirrorTone {
  return {
    bar: "rgba(139, 92, 246, 0.95)",
    bg: "rgba(139, 92, 246, 0.14)",
    shadow: "0 0 20px rgba(139, 92, 246, 0.22)",
  };
}

/** Thick left callout when the user applied a preview-line rewrite. */
function mirrorAppliedStyles(): MirrorTone {
  return {
    bar: "rgba(52, 211, 153, 0.92)",
    bg: "rgba(52, 211, 153, 0.14)",
    shadow: "0 0 20px rgba(52, 211, 153, 0.22)",
  };
}

/** Thick left callout on the preview mirror — aligned with score tier (strong / fair / weak). */
function mirrorToneStyles(score: number): MirrorTone {
  if (score >= 75) {
    return {
      bar: "rgba(52, 211, 153, 0.92)",
      bg: "rgba(52, 211, 153, 0.12)",
      shadow: "0 0 20px rgba(52, 211, 153, 0.18)",
    };
  }
  if (score >= 55) {
    return {
      bar: "rgba(245, 158, 11, 0.95)",
      bg: "rgba(245, 158, 11, 0.1)",
      shadow: "0 0 18px rgba(245, 158, 11, 0.16)",
    };
  }
  return {
    bar: "rgba(248, 113, 113, 0.95)",
    bg: "rgba(248, 113, 113, 0.11)",
    shadow: "0 0 20px rgba(248, 113, 113, 0.18)",
  };
}

type PreviewStyleId = "classic" | "modern" | "compact";

import {
  resumeLayoutCssVarsForPreviewStyle,
  type TBFontSize,
  type TBPageWidth,
  type TBFont,
} from "@/lib/resumeLayout";


const PREVIEW_FONT_SIZE_STORAGE_KEY = "rn_preview_font_size";
const PREVIEW_PAGE_WIDTH_STORAGE_KEY = "rn_preview_page_width";
const PREVIEW_FONT_STORAGE_KEY = "rn_preview_font";
const PREVIEW_HEADER_ALIGN_STORAGE_KEY = "rn_preview_header_align";

function readStoredPreviewFontSize(): TBFontSize {
  if (typeof window === "undefined") return "medium";
  try {
    const raw = localStorage.getItem(PREVIEW_FONT_SIZE_STORAGE_KEY);
    if (raw === "small" || raw === "medium" || raw === "large") return raw;
  } catch {
    /* ignore */
  }
  return "medium";
}

function readStoredPreviewPageWidth(): TBPageWidth {
  if (typeof window === "undefined") return "standard";
  try {
    const raw = localStorage.getItem(PREVIEW_PAGE_WIDTH_STORAGE_KEY);
    if (raw === "narrow" || raw === "standard" || raw === "wide") return raw;
  } catch {
    /* ignore */
  }
  return "standard";
}

function readStoredPreviewFont(): TBFont {
  if (typeof window === "undefined") return "Helvetica";
  try {
    const raw = localStorage.getItem(PREVIEW_FONT_STORAGE_KEY);
    if (raw === "Helvetica" || raw === "Times-Roman" || raw === "Courier") return raw;
  } catch {
    /* ignore */
  }
  return "Helvetica";
}

type PreviewHeaderAlign = "left" | "center";

function readStoredPreviewHeaderAlign(): PreviewHeaderAlign {
  if (typeof window === "undefined") return "left";
  try {
    const raw = localStorage.getItem(PREVIEW_HEADER_ALIGN_STORAGE_KEY);
    if (raw === "left" || raw === "center") return raw;
  } catch {
    /* ignore */
  }
  return "left";
}

/** Compact segmented icon control for the preview toolbar (width / size / font). */
function PreviewSegControl<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ id: T; title: string; icon: React.ReactNode }>;
  onChange: (v: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      title={label}
      style={{
        display: "inline-flex",
        alignItems: "stretch",
        border: "1px solid var(--border)",
        borderRadius: 8,
        overflow: "hidden",
        background: "var(--surface)",
        flexShrink: 0,
      }}
    >
      {options.map((o, i) => {
        const active = value === o.id;
        return (
          <button
            key={o.id}
            type="button"
            title={o.title}
            aria-label={`${label}: ${o.title}`}
            aria-pressed={active}
            onClick={() => onChange(o.id)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              minWidth: 30,
              height: 28,
              padding: 0,
              border: "none",
              borderLeft: i === 0 ? "none" : "1px solid var(--border)",
              cursor: "pointer",
              background: active ? "var(--accent)" : "transparent",
              color: active ? "#fff" : "var(--muted)",
              transition: "background 0.12s, color 0.12s",
            }}
          >
            {o.icon}
          </button>
        );
      })}
    </div>
  );
}

const PREVIEW_WIDTH_SEG: ReadonlyArray<{ id: TBPageWidth; title: string; icon: React.ReactNode }> = [
  { id: "narrow", title: "Narrow", icon: <span style={{ display: "block", width: 7, height: 13, border: "1.5px solid currentColor", borderRadius: 1.5 }} /> },
  { id: "standard", title: "Standard", icon: <span style={{ display: "block", width: 11, height: 13, border: "1.5px solid currentColor", borderRadius: 1.5 }} /> },
  { id: "wide", title: "Wide", icon: <span style={{ display: "block", width: 15, height: 13, border: "1.5px solid currentColor", borderRadius: 1.5 }} /> },
];

const PREVIEW_FONT_SIZE_SEG: ReadonlyArray<{ id: TBFontSize; title: string; icon: React.ReactNode }> = [
  { id: "small", title: "Small", icon: <span style={{ fontSize: 9, fontWeight: 800, lineHeight: 1 }}>A</span> },
  { id: "medium", title: "Medium", icon: <span style={{ fontSize: 12, fontWeight: 800, lineHeight: 1 }}>A</span> },
  { id: "large", title: "Large", icon: <span style={{ fontSize: 15, fontWeight: 800, lineHeight: 1 }}>A</span> },
];

const PREVIEW_FONT_SEG: ReadonlyArray<{ id: TBFont; title: string; icon: React.ReactNode }> = [
  { id: "Helvetica", title: "Helvetica (sans-serif)", icon: <span style={{ fontSize: 12, fontWeight: 700, lineHeight: 1, fontFamily: "'Helvetica Neue', Helvetica, Arial, sans-serif" }}>Aa</span> },
  { id: "Times-Roman", title: "Times Roman (serif)", icon: <span style={{ fontSize: 12, fontWeight: 700, lineHeight: 1, fontFamily: "'Times New Roman', Georgia, serif" }}>Aa</span> },
  { id: "Courier", title: "Courier (monospace)", icon: <span style={{ fontSize: 11, fontWeight: 700, lineHeight: 1, fontFamily: "'Courier New', Courier, monospace" }}>Aa</span> },
];

const PREVIEW_HEADER_ALIGN_SEG: ReadonlyArray<{ id: PreviewHeaderAlign; title: string; icon: React.ReactNode }> = [
  { id: "left", title: "Left-aligned header", icon: (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path d="M2 4h12M2 8h7M2 12h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  ) },
  { id: "center", title: "Centered header", icon: (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path d="M2 4h12M4.5 8h7M3 12h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  ) },
];

/** When the API omits `extractedText`, rebuild a minimal "page" from bullets + section headers.
 *  Only emits the heading for the section that has bullets — avoids empty PROJECTS/EDUCATION shells. */
function syntheticExtractFromBullets(bullets: BulletItem[], sections: SectionItem[]): string {
  if (!bullets.length) return "";
  const bulletLines = bullets.map((b) => "- " + b.originalBullet.trim()).filter(Boolean);
  if (sections.length > 0) {
    const sectionNames = sections.map((s) => s.section.toUpperCase());
    const expIdx = sectionNames.findIndex((n) => n.includes("EXPERIENCE") || n.includes("WORK"));
    const heading = expIdx >= 0 ? sectionNames[expIdx] : sectionNames[0];
    return [heading, ...bulletLines].filter(Boolean).join("\n");
  }
  return bulletLines.join("\n");
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  const copy = useCallback(async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback for older browsers
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }, [text]);

  return (
    <button
      onClick={copy}
      title="Copy improved bullet to clipboard"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
        padding: "4px 10px",
        borderRadius: 7,
        border: `1px solid ${copied ? "rgba(52,211,153,0.5)" : "rgba(52,211,153,0.3)"}`,
        background: copied ? "rgba(52,211,153,0.15)" : "rgba(52,211,153,0.08)",
        color: "var(--green)",
        fontSize: 10.5,
        fontWeight: 600,
        cursor: "pointer",
        transition: "background-color 0.15s, border-color 0.15s, color 0.15s, box-shadow 0.15s, transform 0.15s, opacity 0.15s",
        fontFamily: "inherit",
        letterSpacing: 0.2,
        flexShrink: 0,
      }}
      onMouseEnter={e => { if (!copied) { e.currentTarget.style.background = "rgba(52,211,153,0.18)"; } }}
      onMouseLeave={e => { if (!copied) { e.currentTarget.style.background = "rgba(52,211,153,0.08)"; } }}
    >
      {copied ? (
        <>
          <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
            <path d="M2 6l3 3 5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          Copied!
        </>
      ) : (
        <>
          <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
            <rect x="4" y="1" width="7" height="8" rx="1" stroke="currentColor" strokeWidth="1.2"/>
            <rect x="1" y="3" width="7" height="8" rx="1" stroke="currentColor" strokeWidth="1.2"/>
          </svg>
          Copy
        </>
      )}
    </button>
  );
}

export default function AnnotatedResumePanel({
  bulletAnalysis,
  sectionFeedback,
  activeCategory,
  activeCategoryLabel = "",
  rewriteEdits,
  patchBulletRewrite,
  previewLineOverrides,
  patchPreviewLine,
  selectedBulletIndex = null,
  onBulletLinkedSelect,
  summaryFlagged = false,
  onSummarySelect,
  summaryHint,
  summaryOverride,
  fieldOverrides,
  onFieldEdit,
  fieldsEditable = false,
  extractedText,
  structuredResume = null,
  structuredResumeAuthoritative = false,
  flatTextFallback = false,
  resumeHeader,
  onOpenBuilder,
  builderReady = false,
  builderOpening = false,
  presentationOnly = false,
  pulseBulletIndex = null,
  restoredResumeNoPdfHint = false,
  onEditInTemplateBuilder,
  editInBuilderEnabled = true,
  onExportDocx,
  exportDocxEnabled = true,
  exportingResume = false,
  exportError = null,
  categoryAssignmentOpts,
  tailorGapFixHighlights = [],
  tailorAppliedHighlights = [],
  gapFixTargetBulletIndices = NO_BULLET_INDICES,
  tailorAppliedBulletIndices = new Set<number>(),
  downloadSurface = "analyze",
  appliedPillPairs = [],
  keywordHighlightTerms = [],
  keywordHighlightsEnabled = true,
  onKeywordHighlightsEnabledChange,
  exportRoleLabel = "",
  onSummaryEdit,
  hiddenPaths,
  onToggleBulletHidden,
  onBulletOp,
  scoreEstimate = null,
}: Props) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);
  // Section box-wise editing: track selected section by its block index
  // (transient highlight only — cleared on reorder).
  const [selectedSectionIdx, setSelectedSectionIdx] = useState<number | null>(null);
  // Section heading edits: key = stable section key (`experience`, `extra.0`, …)
  // so an edited name survives a reorder. Session-only.
  const [sectionEdits, setSectionEdits] = useState<Record<string, string>>({});
  // Session reorder override: array of section keys in the desired order.
  const [sectionOrderOverride, setSectionOrderOverride] = useState<string[] | null>(null);
  // Style preset selector removed from the toolbar — the preview uses a fixed
  // default preset; users adjust width / size / font via the icon controls.
  const previewStyleId: PreviewStyleId = "classic";
  const [previewPageWidth, setPreviewPageWidth] = useState<TBPageWidth>(() => readStoredPreviewPageWidth());
  const [previewFontSize, setPreviewFontSize] = useState<TBFontSize>(() => readStoredPreviewFontSize());
  const [previewFont, setPreviewFont] = useState<TBFont>(() => readStoredPreviewFont());
  const [previewHeaderAlign, setPreviewHeaderAlign] = useState<PreviewHeaderAlign>(() => readStoredPreviewHeaderAlign());
  const [highlightsEnabled, setHighlightsEnabled] = useState(() => {
    if (typeof window === "undefined") return true;
    try {
      return sessionStorage.getItem("rn_preview_highlights") !== "0";
    } catch {
      return true;
    }
  });
  const scrollRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  // Where does page 1 end? The Analyze canvas is where people iterate on
  // content, so "will this still fit on one page" is the question being asked
  // on every edit — and the answer was only discoverable by downloading.
  const pageFit = usePageOverflow(paperRef);

  // The paper is laid out at true Letter width (816px) and shrunk to fit this
  // column, so the preview shows the page the PDF will be. It used to reflow
  // at whatever width the column had: the same text on a 590px "page" looked
  // full, then filled half of the real 816px one in the download, and the
  // "page 1 ends" rule sat at a height that meant nothing at that width.
  const [fitScale, setFitScale] = useState(1);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const cs = getComputedStyle(el);
      const avail = el.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
      if (!(avail > 0)) return;
      // Three decimals: a subpixel wobble must not restart layout on every frame.
      const next = Math.min(1, Math.round((avail / LETTER_WIDTH_PX) * 1000) / 1000);
      setFitScale((prev) => (prev === next ? prev : next));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, []);

  // Callback to handle section selection from preview
  const onSectionSelected = useCallback((blockIdx: number) => {
    setSelectedSectionIdx(selectedSectionIdx === blockIdx ? null : blockIdx);
  }, [selectedSectionIdx]);

  // Callback to update a section heading edit (keyed by section key)
  const patchSectionEdit = useCallback((sectionKey: string, value: string | null) => {
    setSectionEdits((prev) => {
      if (value === null || value === "") {
        const { [sectionKey]: _omit, ...rest } = prev;
        return rest;
      }
      return { ...prev, [sectionKey]: value };
    });
  }, []);

  // Commit a new section order from the inline up/down controls. Reordering
  // shifts block indices, so drop any transient selection to avoid a stale
  // highlight landing on the wrong heading.
  const onReorderSections = useCallback((order: string[]) => {
    setSectionOrderOverride(order);
    setSelectedSectionIdx(null);
  }, []);

  // HTML→Chromium PDF export (same pipeline ResumeBuilder uses for its
  // "Download PDF rendered from HTML — WYSIWYG, no LaTeX" button). The
  // exported PDF is a literal capture of paperRef.current's outerHTML, so
  // the download matches the preview byte-for-byte instead of going through
  // the lossy LaTeX renderer.
  const { exportPdf: exportHtmlPdf, exporting: htmlPdfExporting, error: htmlPdfError } = useHtmlPdfExport();
  const candidateProfile = useResumeAnalyzeStore((s) => s.extractedText);
  const structuredFromStore = useResumeAnalyzeStore((s) => s.structuredResume);
  const effectiveStructured = structuredResume ?? structuredFromStore;
  const htmlPdfFilename = useMemo(
    () => buildNameRoleExportFilename(
      candidateProfile || extractedText || "",
      exportRoleLabel,
      effectiveStructured,
      "pdf",
    ),
    [candidateProfile, extractedText, exportRoleLabel, effectiveStructured],
  );
  const handleHtmlPdfDownload = useCallback(() => {
    if (!paperRef.current) return;
    void exportHtmlPdf(paperRef.current, htmlPdfFilename, { surface: downloadSurface, highlightsEnabled });
  }, [exportHtmlPdf, htmlPdfFilename, highlightsEnabled, downloadSurface]);

  // A one-time "Download fixed PDF" request from the Library (via Analyze).
  // Exported on the next frame so the restored edits are painted, and always
  // WITHOUT score highlights: a downloaded résumé must not carry review tints.
  const fixedDownloadPending = useFixedPdfDownloadRequest((s) => s.pending);
  useEffect(() => {
    if (!fixedDownloadPending) return;
    const raf = requestAnimationFrame(() => {
      const el = paperRef.current;
      if (!el) return;
      useFixedPdfDownloadRequest.getState().clear();
      void exportHtmlPdf(el, htmlPdfFilename, { surface: downloadSurface, highlightsEnabled: false });
    });
    return () => cancelAnimationFrame(raf);
  }, [fixedDownloadPending, exportHtmlPdf, htmlPdfFilename, downloadSurface]);

  // ── Live page-count estimate + overflow notice ──────────────────────────────
  // The paper renders at US-Letter proportions (8.5 × 11), so estimated pages =
  // rendered height / (width × 11/8.5). A ResizeObserver keeps it current as
  // bullets are added/edited; crossing to MORE pages fires a one-time toast so
  // the user knows the added content just pushed the PDF onto another page.
  const [pageCountEstimate, setPageCountEstimate] = useState(1);
  const [pageOverflowNotice, setPageOverflowNotice] = useState<string | null>(null);
  const prevPageCountRef = useRef<number | null>(null);
  useEffect(() => {
    const el = paperRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const compute = () => {
      const w = el.offsetWidth;
      // The paper's own height, not scrollHeight: the "page 1 ends" rule is
      // absolutely positioned at 11in inside the paper, so scrollHeight always
      // reached past page one and a half-page résumé was labelled "~2 pages".
      const h = el.offsetHeight;
      if (!w || !h) return;
      const pageH = w * (11 / 8.5);
      // Small tolerance so a 1-2px rounding overflow doesn't claim a new page.
      const count = Math.max(1, Math.ceil(h / pageH - 0.02));
      setPageCountEstimate(count);
      const prev = prevPageCountRef.current;
      // First measurement is the baseline — never toast on initial render.
      if (prev !== null && count > prev) {
        setPageOverflowNotice(
          `Your résumé now spans about ${count} pages — the newest content pushed it past page ${prev}.`,
        );
      }
      prevPageCountRef.current = count;
    };
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    compute();
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (!pageOverflowNotice) return;
    const t = setTimeout(() => setPageOverflowNotice(null), 7000);
    return () => clearTimeout(t);
  }, [pageOverflowNotice]);

  const toggleHighlights = useCallback(() => {
    setHighlightsEnabled((on) => {
      const next = !on;
      try {
        sessionStorage.setItem("rn_preview_highlights", next ? "1" : "0");
      } catch { /* ignore */ }
      return next;
    });
  }, []);
  const [mirrorBox, setMirrorBox] = useState<MirrorBox>({
    top: 0,
    height: 0,
    opacity: 0,
    bar: "transparent",
    bg: "transparent",
    shadow: "none",
  });

  const fullExtract = (extractedText ?? "").trim();
  const syntheticExtract = useMemo(
    () => syntheticExtractFromBullets(bulletAnalysis, sectionFeedback).trim(),
    [bulletAnalysis, sectionFeedback],
  );

  /**
   * True when `fullExtract` is document-like (two+ non-bullet rows, or one row that is
   * not only a known section title — e.g. a name line before bullets). Keeps real extract
   * so identity is not dropped in favor of bullet-only synthetic glue.
   */
  const fullExtractHasStructure = useMemo(() => {
    if (!fullExtract) return false;
    const lines = fullExtract.split("\n").map((l) => l.trim()).filter(Boolean);
    const nonBulletLines = lines.filter((l) => !/^[\s]*[-•–—*\u2022]/.test(l));
    if (nonBulletLines.length >= 2) return true;
    if (
      nonBulletLines.length === 1
      && !lineLooksLikeStandaloneSectionHeading(nonBulletLines[0])
    ) return true;
    return false;
  }, [fullExtract]);

  const previewIdentityLines = useMemo(
    () => mergeResumeHeaderSources(resumeHeader, fullExtract),
    [resumeHeader, fullExtract],
  );

  /**
   * Use the full extract when it has real structure; fall back to the synthetic
   * version (which injects sectionFeedback headings) when it is a bare bullet dump.
   * When synthetic, still prepend name/contact from the API or full extract so the
   * mirror does not start at PROFESSIONAL EXPERIENCE only.
   */
  const effectiveExtracted = useMemo(() => {
    const shell = fullExtractHasStructure
      ? fullExtract
      : (syntheticExtract || fullExtract);
    const body = shell.trim();
    if (
      !fullExtractHasStructure
      && previewIdentityLines.length > 0
      && body !== ""
    ) {
      return [...previewIdentityLines, body].join("\n");
    }
    return shell;
  }, [
    fullExtractHasStructure,
    fullExtract,
    syntheticExtract,
    previewIdentityLines,
  ]);

  const extractKind: "full" | "synthetic" | "none" = fullExtractHasStructure
    ? "full"
    : syntheticExtract
      ? "synthetic"
      : fullExtract
        ? "synthetic"
        : "none";
  const useLiveDoc = extractKind !== "none";
  const previewStyleVars = useMemo(
    () => ({
      ...resumeLayoutCssVarsForPreviewStyle(
        previewStyleId,
        previewPageWidth,
        undefined,           // accent follows the style preset (no separate color picker)
        previewFontSize,
        previewFont,
      ),
      // Header (name + contact) alignment — cascades to AnalyzeLiveResumeBody's
      // header block; captured on paperRef so the Chromium export matches.
      "--az-resume-header-align": previewHeaderAlign,
      "--az-resume-header-justify": previewHeaderAlign === "center" ? "center" : "flex-start",
    }) as CSSProperties,
    [previewStyleId, previewPageWidth, previewFontSize, previewFont, previewHeaderAlign],
  );

  const setPreviewFontSizePersisted = useCallback((size: TBFontSize) => {
    setPreviewFontSize(size);
    try {
      localStorage.setItem(PREVIEW_FONT_SIZE_STORAGE_KEY, size);
    } catch {
      /* ignore */
    }
  }, []);

  const setPreviewPageWidthPersisted = useCallback((width: TBPageWidth) => {
    setPreviewPageWidth(width);
    try {
      localStorage.setItem(PREVIEW_PAGE_WIDTH_STORAGE_KEY, width);
    } catch {
      /* ignore */
    }
  }, []);

  const setPreviewFontPersisted = useCallback((font: TBFont) => {
    setPreviewFont(font);
    try {
      localStorage.setItem(PREVIEW_FONT_STORAGE_KEY, font);
    } catch {
      /* ignore */
    }
  }, []);

  const setPreviewHeaderAlignPersisted = useCallback((align: PreviewHeaderAlign) => {
    setPreviewHeaderAlign(align);
    try {
      localStorage.setItem(PREVIEW_HEADER_ALIGN_STORAGE_KEY, align);
    } catch {
      /* ignore */
    }
  }, []);

  // A bullet with an applied preview override counts as resolved: the banner
  // and "N/M need work" chip should clear as the user works through fixes.
  const resolvedBulletIndices = useMemo(
    () => new Set(Object.keys(previewLineOverrides).map(Number)),
    [previewLineOverrides],
  );
  const flaggedCount = activeCategory
    ? countBulletsInCategory(bulletAnalysis, activeCategory, categoryAssignmentOpts, resolvedBulletIndices)
    : 0;
  const totalCount = bulletAnalysis.length;
  const categoryLabel = activeCategoryLabel.trim() || "this category";

  /** Maps `data-bullet-idx` on the preview page to a thick, score-colored frame (split / presentation column). */
  const updateMirrorPosition = useCallback(() => {
    if (!presentationOnly) {
      setMirrorBox(withMirrorHidden);
      return;
    }
    const idx = selectedBulletIndex;
    const paper = paperRef.current;
    if (idx == null || !paper) {
      setMirrorBox(withMirrorHidden);
      return;
    }
    const el = paper.querySelector(`[data-bullet-idx="${idx}"]`) as HTMLElement | null;
    if (!el) {
      setMirrorBox(withMirrorHidden);
      return;
    }
    const paperRect = paper.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    const pad = 6;
    // The frame is positioned in the paper's own pixels, and the paper is
    // shown zoomed to fit. Both rects come back in the same units, so their
    // ratio to the paper's laid-out width converts either kind to paper pixels.
    const shown = paper.offsetWidth > 0 && paperRect.width > 0 ? paperRect.width / paper.offsetWidth : 1;
    // Whole pixels. A subpixel read that flips between 100.2 and 100.4 would
    // otherwise write a new box on every measurement and restart the layout effect.
    const top = Math.round((elRect.top - paperRect.top) / shown - pad * 0.35);
    const height = Math.round(elRect.height / shown + pad);
    if (!Number.isFinite(top) || !Number.isFinite(height)) {
      setMirrorBox(withMirrorHidden);
      return;
    }
    const bullet = bulletAnalysis[idx];
    const score = bullet?.score ?? 60;
    const previewApplied = previewLineOverrides[idx] !== undefined;
    const tone = previewApplied
      ? mirrorAppliedStyles()
      : gapFixTargetBulletIndices.includes(idx)
        ? mirrorGapFixStyles()
        : mirrorToneStyles(score);
    const next: MirrorBox = { top, height, opacity: 1, ...tone };
    // Returning a fresh object when nothing moved is what looped the preview
    // after a scan result mounted (React error #185).
    setMirrorBox((prev) => (sameMirror(prev, next) ? prev : next));
  }, [presentationOnly, selectedBulletIndex, bulletAnalysis, effectiveExtracted, previewLineOverrides,
      gapFixTargetBulletIndices]);

  useLayoutEffect(() => {
    updateMirrorPosition();
    const id = requestAnimationFrame(() => updateMirrorPosition());
    return () => cancelAnimationFrame(id);
  }, [updateMirrorPosition]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => updateMirrorPosition();
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [updateMirrorPosition]);

  useEffect(() => {
    const paper = paperRef.current;
    if (!paper || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => updateMirrorPosition());
    ro.observe(paper);
    return () => ro.disconnect();
  }, [updateMirrorPosition]);

  useEffect(() => {
    const onResize = () => updateMirrorPosition();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [updateMirrorPosition]);

  // Scroll first highlighted bullet when category changes (sidebar drives preview).
  useEffect(() => {
    if (!activeCategory) return;
    const idx = bulletAnalysis.findIndex((b, i) =>
      bulletBelongsToCategory(b, activeCategory, bulletAnalysis, i, categoryAssignmentOpts),
    );
    if (idx < 0) return;
    const id = window.setTimeout(() => {
      scrollRef.current
        ?.querySelector?.(`[data-bullet-idx="${idx}"]`)
        ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 60);
    return () => window.clearTimeout(id);
  }, [activeCategory, bulletAnalysis, categoryAssignmentOpts]);

  // Scroll selected bullet into view (preview drives sidebar).
  useEffect(() => {
    if (selectedBulletIndex == null) return;
    const idx = selectedBulletIndex;
    const id = window.setTimeout(() => {
      scrollRef.current
        ?.querySelector?.(`[data-bullet-idx="${idx}"]`)
        ?.scrollIntoView({ behavior: "smooth", block: presentationOnly ? "center" : "nearest" });
    }, 40);
    return () => window.clearTimeout(id);
  }, [selectedBulletIndex, presentationOnly]);

  return (
    <div
      className="rw-annotated-panel"
      style={{
        // Page-overflow toast is absolutely positioned against this root.
        width: presentationOnly ? "100%" : 460,
        minWidth: presentationOnly ? 0 : undefined,
        flexShrink: 0,
        borderLeft: presentationOnly ? "1px solid var(--border)" : "1px solid var(--border)",
        background: presentationOnly
          ? "#ffffff"
          : "linear-gradient(180deg, var(--surface2) 0%, var(--surface) 55%, var(--surface2) 100%)",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        position: "relative",
        ...(presentationOnly
          ? {
              flex: 1,
              minHeight: 0,
              maxHeight: "100%",
              alignSelf: "stretch",
            }
          : { maxHeight: "100vh" }),
        fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
      }}
    >
      {pageOverflowNotice && (
        <div
          role="status"
          style={{
            position: "absolute",
            left: 12,
            right: 12,
            bottom: 12,
            zIndex: 40,
            display: "flex",
            alignItems: "flex-start",
            gap: 8,
            background: "var(--surface)",
            border: "1px solid rgba(245,158,11,0.5)",
            borderRadius: 9,
            boxShadow: "0 8px 24px rgba(0,0,0,0.16)",
            padding: "9px 11px",
            fontSize: 11.5,
            lineHeight: 1.45,
            color: "var(--text)",
          }}
        >
          <span aria-hidden="true" style={{ color: "var(--amber-ink, #b45309)", lineHeight: 1.2 }}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
              <path d="M6 3h8l4 4v14H6V3z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
              <path d="M14 3v5h5M12 11v4M12 18h.01" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <span style={{ flex: 1 }}>
            {pageOverflowNotice}{" "}
            <span style={{ color: "var(--muted)" }}>Hide or tighten bullets to pull it back.</span>
          </span>
          <button
            type="button"
            onClick={() => setPageOverflowNotice(null)}
            aria-label="Dismiss"
            style={{ background: "none", border: "none", cursor: "pointer", color: "var(--muted)", padding: 2, lineHeight: 1, flexShrink: 0 }}
          >
            ✕
          </button>
        </div>
      )}
      {!presentationOnly && (
      <div style={{
        padding: "10px 14px",
        borderBottom: "1px solid var(--border)",
        background: "var(--surface2)",
        flexShrink: 0,
        display: "flex",
        flexWrap: "wrap",
        gap: 8,
        alignItems: "center",
        justifyContent: "space-between",
      }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, flex: "1 1 260px", minWidth: 0 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <button
            type="button"
            disabled={!builderReady || builderOpening || !onOpenBuilder}
            onClick={e => { e.preventDefault(); onOpenBuilder?.(); }}
            title="Open Résumé Builder to pick a layout and tailor to a job"
            style={{
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: 0.03,
              textTransform: "uppercase",
              padding: "7px 12px",
              borderRadius: 8,
              border: "none",
              background: builderReady ? "linear-gradient(180deg, #ff9966 0%, #fb7c44 100%)" : "var(--surface3)",
              color: "#fff",
              cursor: builderReady ? "pointer" : "not-allowed",
              fontFamily: "inherit",
              boxShadow: builderReady ? "0 2px 0 rgba(214,93,41,0.35)" : "none",
            }}
          >
            {builderOpening ? "Opening…" : "Résumé builder"}
          </button>
          <button
            type="button"
            disabled={!builderReady || !onOpenBuilder}
            onClick={e => { e.preventDefault(); onOpenBuilder?.(); }}
            title="Tune suggestions and apply drafts in Résumé Builder"
            style={{
              fontSize: 11,
              fontWeight: 600,
              padding: "7px 12px",
              borderRadius: 8,
              border: "1px solid var(--border-h)",
              background: "var(--surface)",
              color: "var(--text)",
              cursor: builderReady ? "pointer" : "not-allowed",
              fontFamily: "inherit",
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
            }}
          >
            <span style={{ fontSize: 12 }}>✨</span>
            Magic write
          </button>
          </div>
        </div>
        <button
          type="button"
          disabled
          title="Re-run analysis after you change the source file"
          style={{
            fontSize: 11,
            fontWeight: 600,
            padding: "6px 10px",
            borderRadius: 8,
            border: "1px dashed var(--border-h)",
            background: "var(--surface)",
            color: "var(--dim)",
            cursor: "not-allowed",
            fontFamily: "inherit",
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
          }}
        >
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
            <path d="M6 2v2M6 8v2M3 4l-1.2 1.2M10.2 6.8L9 8M3 8l-1.2-1.2M10.2 5.2L9 4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round"/>
            <rect x="4" y="5" width="4" height="4" rx="0.5" stroke="currentColor" strokeWidth="1.2"/>
          </svg>
          Re-score
        </button>
      </div>
      )}

      {/* Panel sub-header */}
      <div style={{
        borderBottom: "1px solid var(--border)",
        background: "var(--surface)",
        flexShrink: 0,
      }}>
        <div style={{
          padding: presentationOnly ? "8px 12px" : "10px 16px",
          display: "flex",
          alignItems: "center",
          justifyContent: presentationOnly ? "flex-end" : "space-between",
          gap: 10,
          flexWrap: "wrap",
        }}>
          {!presentationOnly ? (
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <div style={{
                fontSize: 10,
                fontWeight: 800,
                color: "var(--muted)",
                letterSpacing: 0.56,
                textTransform: "uppercase",
                display: "flex",
                alignItems: "center",
                gap: 6,
              }}>
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden>
                  <path d="M3 14V3a1 1 0 011-1h8a1 1 0 011 1v11l-2.5-1.5L8 14l-2.5-1.5L3 14z" stroke="currentColor" strokeWidth="1.35" strokeLinejoin="round"/>
                </svg>
                {useLiveDoc ? "Edit" : "Analyzed lines"}
              </div>
          </div>
          ) : null}
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginLeft: presentationOnly ? 0 : "auto" }}>
          {activeCategory === "summary" ? (
            <div style={{
              fontSize: 11,
              fontWeight: 700,
              color: "var(--amber-ink, #b45309)",
              background: "rgba(245,158,11,0.10)",
              border: "1px solid rgba(245,158,11,0.35)",
              padding: "3px 10px",
              borderRadius: 20,
            }}>
              Summary flagged — rewrite available
            </div>
          ) : activeCategory ? (
            <div style={{
              fontSize: 11,
              fontWeight: 700,
              color: flaggedCount > 0 ? "var(--red)" : "var(--green)",
              background: flaggedCount > 0 ? "var(--red-bg)" : "var(--green-bg)",
              border: `1px solid ${flaggedCount > 0 ? "rgba(248,81,73,0.35)" : "rgba(63,185,80,0.35)"}`,
              padding: "3px 10px",
              borderRadius: 20,
            }}>
              {flaggedCount > 0
                ? `${flaggedCount}/${totalCount} need work here`
                : `No bullets flagged in ${categoryLabel}`}
            </div>
          ) : totalCount > 0 ? (
            <div style={{
              fontSize: 11,
              fontWeight: 500,
              color: "var(--muted)",
            }}>
              {totalCount} lines scored
            </div>
          ) : null}
          {useLiveDoc ? (
            <div
              className="az-pdf-ignore"
              aria-label="Preview style controls"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                // The three segmented groups are a rigid row; without these the
                // set overflows a narrow preview pane and the toolbar clips
                // instead of wrapping onto a second line.
                flexWrap: "wrap",
                minWidth: 0,
              }}
            >
              <PreviewSegControl
                label="PDF width"
                value={previewPageWidth}
                onChange={setPreviewPageWidthPersisted}
                options={PREVIEW_WIDTH_SEG}
              />
              <PreviewSegControl
                label="Font size"
                value={previewFontSize}
                onChange={setPreviewFontSizePersisted}
                options={PREVIEW_FONT_SIZE_SEG}
              />
              <PreviewSegControl
                label="Font"
                value={previewFont}
                onChange={setPreviewFontPersisted}
                options={PREVIEW_FONT_SEG}
              />
              <PreviewSegControl
                label="Header"
                value={previewHeaderAlign}
                onChange={setPreviewHeaderAlignPersisted}
                options={PREVIEW_HEADER_ALIGN_SEG}
              />
            </div>
          ) : null}
          {useLiveDoc && keywordHighlightTerms.length > 0 && onKeywordHighlightsEnabledChange ? (
            <label
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                fontSize: 10.5,
                fontWeight: 600,
                color: "var(--muted)",
                cursor: "pointer",
                userSelect: "none",
                flexShrink: 0,
              }}
              title="Show or hide job-description keyword matches"
            >
              <input
                type="checkbox"
                checked={keywordHighlightsEnabled}
                onChange={(event) => onKeywordHighlightsEnabledChange(event.target.checked)}
                style={{ accentColor: "var(--accent)", cursor: "pointer" }}
              />
              Matched keywords
            </label>
          ) : null}
          {useLiveDoc ? (
            <label
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                fontSize: 10.5,
                fontWeight: 600,
                color: "var(--muted)",
                cursor: "pointer",
                userSelect: "none",
                flexShrink: 0,
              }}
              title={highlightsEnabled ? "Turn off score and metric highlights in preview and PDF" : "Show score and metric highlights"}
            >
              <input
                type="checkbox"
                checked={highlightsEnabled}
                onChange={toggleHighlights}
                style={{ accentColor: "var(--accent)", cursor: "pointer" }}
              />
              Highlights
            </label>
          ) : null}
          {useLiveDoc ? (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                flexWrap: "wrap",
                justifyContent: "flex-end",
              }}
            >
              {onEditInTemplateBuilder ? (
                <button
                  type="button"
                  disabled={!editInBuilderEnabled}
                  onClick={onEditInTemplateBuilder}
                  title={
                    editInBuilderEnabled
                      ? "Edit full résumé in Template Builder — reorder sections, fix bullets, download PDF"
                      : "Structured résumé data is missing — re-upload and analyze to enable editing"
                  }
                  style={{
                    fontSize: 10.5,
                    fontWeight: 700,
                    padding: "6px 12px",
                    borderRadius: 8,
                    border: "1px solid var(--border-h)",
                    background: editInBuilderEnabled ? "var(--surface3)" : "var(--surface2)",
                    color: editInBuilderEnabled ? "var(--text)" : "var(--dim)",
                    cursor: editInBuilderEnabled ? "pointer" : "not-allowed",
                    fontFamily: "inherit",
                    flexShrink: 0,
                    whiteSpace: "nowrap",
                    opacity: editInBuilderEnabled ? 1 : 0.72,
                  }}
                >
                  Edit in Builder
                </button>
              ) : null}
              {pageCountEstimate > 1 && (
                <span
                  title="Estimated PDF length at US-Letter size. Hide or tighten bullets to fit fewer pages."
                  style={{
                    fontSize: 10,
                    fontWeight: 700,
                    padding: "3px 8px",
                    borderRadius: 999,
                    background: "rgba(245,158,11,0.14)",
                    color: "var(--amber-ink, var(--amber, #b45309))",
                    flexShrink: 0,
                    whiteSpace: "nowrap",
                  }}
                >
                  ~{pageCountEstimate} pages
                </span>
              )}
              {(() => {
                // Use the WYSIWYG HTML→Chromium pipeline. The button stays
                const busy = htmlPdfExporting;
                const enabled = true;
                return (
                  <button
                    type="button"
                    disabled={busy || !enabled}
                    onClick={handleHtmlPdfDownload}
                    title={
                      enabled
                        ? "Download your résumé as a PDF, exactly what you see in the preview."
                        : "PDF export needs a rendered preview — wait for analysis to finish."
                    }
                    aria-label="Download résumé PDF"
                    style={{
                      fontSize: 10.5,
                      fontWeight: 700,
                      letterSpacing: 0.12,
                      padding: "6px 12px",
                      borderRadius: 8,
                      border: "none",
                      background: enabled
                        ? busy ? "var(--surface3)" : "var(--accent)"
                        : "var(--surface2)",
                      color: enabled ? "#fff" : "var(--dim)",
                      cursor: busy ? "wait" : enabled ? "pointer" : "not-allowed",
                      fontFamily: "inherit",
                      flexShrink: 0,
                      whiteSpace: "nowrap",
                      boxShadow: enabled && !busy ? "var(--shadow-sm)" : "none",
                      opacity: enabled ? 1 : 0.72,
                    }}
                  >
                    {busy ? "Generating PDF…" : "Download PDF"}
                  </button>
                );
              })()}
              {onExportDocx ? (
                <button
                  type="button"
                  disabled={exportingResume || !exportDocxEnabled}
                  onClick={onExportDocx}
                  title={
                    exportDocxEnabled
                      ? "Download as Word (.docx) with your edits."
                      : "DOCX export needs a structured résumé from analysis — re-upload your PDF or Word file if this stays disabled."
                  }
                  style={{
                    fontSize: 10.5,
                    fontWeight: 700,
                    padding: "6px 12px",
                    borderRadius: 8,
                    border: "1px solid var(--border-h)",
                    background: exportDocxEnabled ? "var(--surface3)" : "var(--surface2)",
                    color: exportDocxEnabled ? "var(--text)" : "var(--dim)",
                    cursor: exportingResume ? "wait" : exportDocxEnabled ? "pointer" : "not-allowed",
                    fontFamily: "inherit",
                    flexShrink: 0,
                    whiteSpace: "nowrap",
                    opacity: exportDocxEnabled ? 1 : 0.72,
                  }}
                >
                  {exportingResume ? "Exporting…" : "Export DOCX"}
                </button>
              ) : null}
              {scoreEstimate ? <ScoreChangeChip estimate={scoreEstimate} /> : null}
            </div>
          ) : null}
          </div>
        </div>
        {exportError ? (
          <div
            role="alert"
            style={{
              padding: "8px 16px",
              borderTop: "1px solid rgba(248,113,113,0.25)",
              fontSize: 11,
              lineHeight: 1.45,
              color: "var(--red)",
              background: "var(--red-bg)",
            }}
          >
            {exportError}
          </div>
        ) : null}
        {restoredResumeNoPdfHint ? (
          <div
            role="note"
            style={{
              padding: "8px 16px",
              borderTop: "1px solid var(--border)",
              fontSize: 11,
              lineHeight: 1.45,
              color: "var(--muted)",
              background: "var(--surface2)",
            }}
          >
            Opened from saved analysis — your original file is not stored. Use <strong style={{ color: "var(--text)" }}>Download PDF</strong> to export this preview with your edits, or re-upload to analyze a new file.
          </div>
        ) : null}
        {extractKind === "synthetic" && !presentationOnly ? (
          <div
            style={{
              padding: "0 16px 10px",
              fontSize: 10,
              color: "var(--muted)",
              lineHeight: 1.45,
            }}
          >
            Full document text wasn&apos;t returned (re‑analyze after updating the API for name, contact, and sections). Showing bullets as a printable preview.
          </div>
        ) : null}
      </div>

      {/* Section score pills */}
      {!presentationOnly && sectionFeedback.length > 0 && (
        <div style={{
          padding: "8px 14px 10px",
          borderBottom: "1px solid var(--border)",
          display: "flex",
          flexWrap: "wrap",
          gap: 6,
          flexShrink: 0,
          background: "var(--surface)",
        }}>
          {sectionFeedback.map((sf) => (
            <div
              key={sf.section}
              title={sf.feedback}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 4,
                fontSize: 11,
                fontWeight: 600,
                padding: "3px 9px",
                borderRadius: 20,
                background: scoreBg(sf.score),
                border: `1px solid ${scoreColor(sf.score)}33`,
                cursor: "default",
              }}
            >
              <span style={{ color: "var(--muted)", fontWeight: 500 }}>{sf.section}</span>
              <span style={{ color: scoreColor(sf.score) }}>{sf.score}</span>
            </div>
          ))}
        </div>
      )}

      {/* Legend */}
      <div style={{
          padding: "6px 14px",
          borderBottom: "1px solid var(--border)",
          display: "flex",
          alignItems: "center",
          gap: 6,
          flexShrink: 0,
          background: "var(--surface2)",
          flexWrap: "wrap",
        }}>
          {[
            { color: "var(--az-weak-text)", bg: "var(--az-weak-bg)", label: "Needs work" },
            { color: "var(--az-fair-text)", bg: "var(--az-fair-bg)", label: "Fair" },
            { color: "var(--az-strong-text)", bg: "var(--az-strong-bg)", label: "Strong" },
          ].map(({ color, bg, label }) => (
            <span key={label} className="az-legend-pill">
              <span className="az-legend-dot" style={{ background: color, boxShadow: `0 0 0 1px ${color}66` }} />
              {label}
            </span>
          ))}
        </div>

      {activeCategory === "summary" && (
        <div style={{
          padding: "8px 14px",
          borderBottom: "1px solid var(--border)",
          fontSize: 11,
          color: "var(--amber-ink, #b45309)",
          fontWeight: 600,
          flexShrink: 0,
          background: "rgba(245,158,11,0.10)",
        }}>
          <svg width="11" height="11" viewBox="0 0 16 16" fill="none" style={{ marginRight: 5, verticalAlign: "middle" }}>
            <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.4"/>
            <path d="M8 5v3.5l2 1.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          The highlighted summary needs work — see the rewrite on the left.
        </div>
      )}
      {activeCategory && activeCategory !== "summary" && flaggedCount > 0 && (
        <div style={{
          padding: "8px 14px",
          borderBottom: "1px solid var(--border)",
          fontSize: 11,
          color: "var(--red)",
          fontWeight: 600,
          flexShrink: 0,
          background: "var(--red-bg)",
        }}>
          <svg width="11" height="11" viewBox="0 0 16 16" fill="none" style={{ marginRight: 5, verticalAlign: "middle" }}>
            <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.4"/>
            <path d="M8 5v3.5l2 1.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          Highlighted bullets have issues in {categoryLabel}
        </div>
      )}
      {activeCategory && activeCategory !== "summary" && flaggedCount === 0 && (
        <div style={{
          padding: "8px 14px",
          borderBottom: "1px solid var(--border)",
          fontSize: 11,
          color: "var(--green-ink)",
          fontWeight: 600,
          flexShrink: 0,
          background: "var(--green-bg)",
        }}>
          No sample bullets flagged for {categoryLabel}. The category score covers the whole résumé.
        </div>
      )}

      {/* Document preview with score highlights */}
      <div
        ref={scrollRef}
        className="az-resume-scroll"
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          padding: "14px 16px 20px",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div
          className="az-resume-fit"
          style={{
            zoom: fitScale,
            width: LETTER_WIDTH_PX,
            margin: "0 auto",
            flexShrink: 0,
            ["--az-fit-scale" as string]: String(fitScale),
          }}
        >
        <div
          ref={paperRef}
          className={`az-resume-paper${highlightsEnabled ? "" : " az-highlights-off"}`}
          style={{
            ...previewStyleVars,
            position: "relative",
            background: "var(--resume-paper-bg)",
            borderRadius: 3,
            boxShadow: "0 1px 2px rgba(15,23,42,0.06), 0 14px 42px rgba(15,23,42,0.14)",
            border: "1px solid var(--resume-paper-border)",
            width: LETTER_WIDTH_PX,
            boxSizing: "border-box",
          }}
        >
          <PageBoundaryRule overflowPx={pageFit.overflowPx} />
          {presentationOnly && highlightsEnabled && (
            <div
              className="az-pdf-ignore"
              aria-hidden
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: mirrorBox.top,
                height: Math.max(mirrorBox.height, 0),
                opacity: mirrorBox.opacity,
                pointerEvents: "none",
                borderLeft: `8px solid ${mirrorBox.bar}`,
                background: mirrorBox.bg,
                boxShadow: mirrorBox.shadow,
                borderRadius: 6,
                transition:
                  "top 0.28s cubic-bezier(0.4, 0, 0.2, 1), height 0.28s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.35s ease, background 0.2s ease, border-color 0.2s ease",
                zIndex: 2,
              }}
            />
          )}
          {useLiveDoc ? (
              <AnalyzeLiveResumeBody
                extractedText={effectiveExtracted}
                headerInferenceText={fullExtract}
                resumeHeader={resumeHeader}
                structuredResume={structuredResume}
                structuredResumeAuthoritative={structuredResumeAuthoritative}
                flatTextFallback={flatTextFallback}
                bulletAnalysis={bulletAnalysis}
                activeCategory={activeCategory}
                rewriteEdits={rewriteEdits}
                patchBulletRewrite={patchBulletRewrite}
                previewLineOverrides={previewLineOverrides}
                patchPreviewLine={patchPreviewLine}
                selectedBulletIndex={selectedBulletIndex}
                onBulletLinkedSelect={onBulletLinkedSelect}
                summaryFlagged={summaryFlagged}
                onSummarySelect={onSummarySelect}
                summaryHint={summaryHint}
                summaryOverride={summaryOverride}
                fieldOverrides={fieldOverrides}
                onFieldEdit={onFieldEdit}
                onSummaryEdit={onSummaryEdit}
                hiddenPaths={hiddenPaths}
                onToggleBulletHidden={onToggleBulletHidden}
                onBulletOp={onBulletOp}
                fieldsEditable={fieldsEditable}
                presentationOnly={presentationOnly}
                pulseBulletIndex={pulseBulletIndex}
                categoryAssignmentOpts={categoryAssignmentOpts}
                tailorGapFixHighlights={tailorGapFixHighlights}
                tailorAppliedHighlights={tailorAppliedHighlights}
                gapFixTargetBulletIndices={gapFixTargetBulletIndices}
                tailorAppliedBulletIndices={tailorAppliedBulletIndices}
                appliedPillPairs={appliedPillPairs}
                keywordHighlightTerms={keywordHighlightsEnabled ? keywordHighlightTerms : []}
                highlightsEnabled={highlightsEnabled}
                selectedSectionIdx={selectedSectionIdx}
                onSectionSelected={onSectionSelected}
                sectionEdits={sectionEdits}
                patchSectionEdit={patchSectionEdit}
                sectionOrderOverride={sectionOrderOverride}
                onReorderSections={onReorderSections}
              />
          ) : (
          <>
          <div style={{
            padding: "18px 22px 14px",
            borderBottom: "1px solid var(--resume-paper-border)",
            fontSize: 17,
            fontWeight: 700,
            color: "var(--resume-paper-ink)",
            letterSpacing: -0.3,
          }}>
            Résumé lines (no full extract)
          </div>
        {bulletAnalysis.length === 0 ? (
          <div style={{
            padding: "40px 20px",
            textAlign: "center",
            color: "var(--resume-paper-muted)",
            fontSize: 13,
          }}>
            <div style={{ fontSize: 28, marginBottom: 10 }}>📄</div>
            No bullets analyzed yet
          </div>
        ) : (
          bulletAnalysis.map((bullet, i) => {
            const isHighlighted = activeCategory
              ? bulletMatchesAnalysisCategory(bullet, activeCategory, bulletAnalysis, i, categoryAssignmentOpts)
              : false;
            const isHovered = hoveredIdx === i;
            const isExpanded = expandedIdx === i;
            const hasIssues = bullet.issues.length > 0;
            const hasImproved = !!bullet.improvedBullet;
            const baseImproved = bullet.improvedBullet ?? "";
            const draft = rewriteEdits[i] ?? baseImproved;
            const previewLine = previewLineOverrides[i] ?? bullet.originalBullet;
            const previewLineApplied = previewLineOverrides[i] !== undefined;

            let bgColor = "var(--surface2)";

            if (previewLineApplied) {
              bgColor = "var(--green-bg)";
            } else if (activeCategory && isHighlighted) {
              bgColor = "var(--red-bg)";
            } else if (!activeCategory && hasIssues) {
              bgColor = bullet.score < 50
                ? "var(--red-bg)"
                : bullet.score < 70
                ? "var(--yellow-bg)"
                : "var(--green-bg)";
            }

            const showDetail = presentationOnly ? false : (isExpanded || isHovered);

            const isSelected = selectedBulletIndex === i;

            return (
              <div
                key={i}
                data-bullet-idx={i}
                onMouseEnter={() => { if (!presentationOnly) setHoveredIdx(i); }}
                onMouseLeave={() => { if (!presentationOnly) setHoveredIdx(null); }}
                onClick={() => {
                  if (!presentationOnly) setExpandedIdx(isExpanded ? null : i);
                  onBulletLinkedSelect?.(i);
                }}
                style={{
                  padding: "11px 18px 11px 16px",
                  margin: 0,
                  borderRadius: 0,
                  boxShadow: isSelected ? "inset 0 0 0 2px var(--resume-paper-accent)" : undefined,
                  borderLeft: "none",
                  background: isExpanded ? "var(--resume-paper-row-hover)" : isHovered ? "var(--resume-paper-row-hover)" : bgColor,
                  transition: "background 0.15s, box-shadow 0.15s",
                  cursor: hasIssues || hasImproved ? "pointer" : "default",
                  borderBottom: i < bulletAnalysis.length - 1 ? "1px solid var(--resume-paper-border)" : "none",
                }}
              >
                <div style={{ display: "flex", alignItems: "flex-start", gap: presentationOnly ? 0 : 10 }}>
                  {!presentationOnly && (
                  <span style={{
                    fontSize: 10,
                    fontWeight: 800,
                    padding: "2px 7px",
                    borderRadius: 10,
                    background: scoreBg(bullet.score),
                    color: scoreColor(bullet.score),
                    flexShrink: 0,
                    marginTop: 1,
                    lineHeight: 1.5,
                    fontFamily: "system-ui, sans-serif",
                  }}>
                    {bullet.score}
                  </span>
                  )}
                  <span style={{
                    fontSize: 13,
                    color: "var(--resume-paper-ink)",
                    lineHeight: 1.65,
                    fontWeight: isHighlighted || isExpanded ? 500 : 400,
                    flex: 1,
                    transition: "color 0.15s, font-weight 0.15s",
                  }}>
                    {highlightMetricSpans(previewLine)}
                    {!presentationOnly && previewLineApplied && (
                      <span title="Suggestion applied to preview." style={{ marginLeft: 6, fontSize: 9, fontWeight: 700, verticalAlign: "super", color: "var(--green)", letterSpacing: 0.2 }}>
                        ✓
                      </span>
                    )}
                  </span>
                  {!presentationOnly && (hasIssues || hasImproved) && (
                  <svg
                    width="12" height="12" viewBox="0 0 12 12" fill="none"
                    style={{
                      flexShrink: 0,
                      marginTop: 4,
                      color: "var(--resume-paper-muted)",
                      transition: "transform 0.2s",
                      transform: isExpanded ? "rotate(180deg)" : "none",
                    }}
                  >
                    <path d="M2.5 4.5l3.5 3.5 3.5-3.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                  )}
                </div>

                {/* Issue chips — shown when highlighted or expanded/hovered */}
                {showDetail && hasIssues && (
                  <div style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 4,
                    marginTop: 7,
                    paddingLeft: 32,
                  }}>
                    {bullet.issues.map((issue, j) => (
                      <span key={j} style={{
                        fontSize: 10,
                        fontWeight: 500,
                        padding: "2px 7px",
                        borderRadius: 10,
                        background: "rgba(248,113,113,0.10)",
                        color: "var(--red)",
                      }}>
                        {issue}
                      </span>
                    ))}
                  </div>
                )}

                {/* Improved version — shown when expanded or hovered */}
                {showDetail && hasImproved && (
                  <BulletImprovedEditor
                    layout="panel"
                    value={draft}
                    onChange={v => patchBulletRewrite(i, v)}
                    onReset={() => patchBulletRewrite(i, null)}
                    canReset={rewriteEdits[i] !== undefined}
                    toolbarRight={
                      <>
                        <AIEnhanceButton
                          bullet={draft}
                          onEnhanced={(enhanced) => patchBulletRewrite(i, enhanced)}
                          context={{
                            // Full JD text isn't available in this panel — pass the
                            // matched JD keywords + the target role as rewrite hints.
                            jd: categoryAssignmentOpts?.jdKeywords?.join(", ") || undefined,
                            role: exportRoleLabel || undefined,
                          }}
                        />
                        <CopyButton text={draft} />
                      </>
                    }
                    previewLineApplied={previewLineApplied}
                    onReplaceInPreview={() => patchPreviewLine(i, draft.trim())}
                    onRevertPreviewLine={() => patchPreviewLine(i, null)}
                  />
                )}
              </div>
            );
          })
        )}
        </>
          )}
        </div>
        </div>
      </div>
    </div>
  );
}
