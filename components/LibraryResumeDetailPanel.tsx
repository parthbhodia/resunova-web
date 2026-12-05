"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { apiUrl } from "@/lib/utils";
import { displayPdfUrlForResume } from "@/lib/displayResumePdfUrl";
import { shareTargetFor } from "@/lib/libraryShare";

/** Loaded on Share only: it pulls in the résumé and cover letter previews. */
const shareHtmlFor = (item: LibraryItem) =>
  import("@/lib/libraryShareHtml").then(m => m.shareHtmlFor(item));
import { getSupabaseClient } from "@/lib/supabase";
import { type LibraryItem } from "@/lib/supabase";
import { jobHeadline, previewLines as textPreviewLines, resumeRunLabel } from "@/lib/libraryCardText";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import ShareButton from "./ShareButton";
import ResumePublicLinkSettings from "./ResumePublicLinkSettings";

function scoreBand(score: number): "strong" | "mid" | "weak" {
  if (score >= 70) return "strong";
  if (score >= 55) return "mid";
  return "weak";
}

/** Map stored criterion score (typically 1–10) to a 0–100 style display. */
function criterionDisplayScore(score: number): number {
  if (Number.isNaN(score)) return 0;
  if (score <= 10 && score >= 0) return Math.round((score / 10) * 100);
  return Math.round(Math.min(100, Math.max(0, score)));
}

function templateLabelFromTexPath(tex: string | null | undefined): string {
  if (!tex?.trim()) return "—";
  const lower = tex.toLowerCase().replace(/\\/g, "/");
  if (lower.includes("harshibar")) return "Harshibar";
  if (lower.includes("malta-modern") || lower.includes("malta")) return "Malta Modern";
  if (lower.includes("ats-professional") || lower.includes("classic")) return "Classic Pro";
  const parts = tex.replace(/\\/g, "/").split("/").filter(Boolean);
  const seg = parts[parts.length - 2] ?? parts[parts.length - 1] ?? "";
  if (!seg || seg.endsWith(".tex")) return "—";
  return seg.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase());
}

export default function LibraryResumeDetailPanel({
  item,
  loading,
  notFound,
  onClose,
  onTailorNewJob,
  onOpenAnalysis,
  onExportPdf,
  exportingPdf = false,
  exportPdfError = null,
  onTailorAnalysis,
  onEditInTemplateBuilder,
  onOpenInBuilder,
  onDeleteBuilder,
  onDeleteCoverLetter,
  onSelectRun,
  exportLabel,
}: {
  /** Label of the analysis download button ("Download fixed PDF" / "Download PDF"). */
  exportLabel?: string;
  item: LibraryItem | null;
  loading: boolean;
  notFound: boolean;
  onClose: () => void;
  onTailorNewJob: () => void;
  onOpenAnalysis: () => void;
  onExportPdf: () => void;
  exportingPdf?: boolean;
  exportPdfError?: string | null;
  onTailorAnalysis: () => void;
  onEditInTemplateBuilder: () => void;
  onOpenInBuilder: () => void;
  onDeleteBuilder: () => void;
  onDeleteCoverLetter?: () => void;
  /** Open another saved run of the same job (by folder). */
  onSelectRun?: (folder: string) => void;
}) {
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const supabase = getSupabaseClient();
    supabase.auth.getUser().then(({ data }) => setUser(data.user ?? null));
  }, []);

  const meta = item?.kind === "tailored" ? item.record : null;
  const analysis = item?.kind === "analyzed" ? item.analysis : null;
  const builder = item?.kind === "builder" ? item.builder : null;
  const analysisJson = analysis?.result && typeof analysis.result === "object"
    ? analysis.result as Record<string, unknown>
    : {};

  const pdfUrl = useMemo(() => (meta ? displayPdfUrlForResume(meta) : null), [meta]);
  const shareTarget = useMemo(() => (item ? shareTargetFor(item) : null), [item]);
  const pdfSrc = pdfUrl
    ? pdfUrl.startsWith("http")
      ? pdfUrl
      : apiUrl(pdfUrl.startsWith("/") ? pdfUrl : `/${pdfUrl}`)
    : null;

  const createdAt = item?.createdAt ?? null;
  const dateShort = createdAt
    ? new Date(createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
    : "—";

  const titleShort = item?.kind === "analyzed" || item?.kind === "builder"
    ? item.title
    : meta
    ? jobHeadline(meta.company, abbrevRole(meta.role ?? ""), meta.job_description)
    : "";
  const runs = item?.kind === "tailored" ? item.runs ?? [] : [];
  // Opening another run (or item) starts at the top, where the résumé is —
  // otherwise a click in "Scans of this job" changed content off-screen and
  // looked like it did nothing.
  const bodyRef = useRef<HTMLDivElement>(null);
  const viewKey = meta?.folder ?? item?.key ?? "";
  useEffect(() => {
    bodyRef.current?.scrollTo?.({ top: 0 });
  }, [viewKey]);
  const resumeText = meta && typeof meta.resume_doc?.profile === "string" ? meta.resume_doc.profile : "";
  const resumeLines = textPreviewLines(resumeText);
  const jdText = meta?.job_description?.trim() ?? "";
  // Expanded per run: opening another run starts collapsed again.
  const [jdOpenFolder, setJdOpenFolder] = useState<string | null>(null);
  const jdOpen = !!meta && jdOpenFolder === meta.folder;

  return (
    <aside
      className="library-detail-panel"
      data-panel="library-detail"
      style={{
        flexShrink: 0,
        width: "min(100%, 560px)",
        maxWidth: "100%",
        borderLeft: "1px solid var(--border)",
        background: "var(--surface)",
        display: "flex",
        flexDirection: "column",
        minHeight: 0,
        overflow: "hidden",
      }}
    >
      <style>{`
        .library-run-row:not([aria-current="true"]):hover { background: var(--surface3) !important; }
        .library-run-row:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
      `}</style>
      <div
        style={{
          flexShrink: 0,
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: 12,
          padding: "16px 18px 14px",
          borderBottom: "1px solid var(--border)",
        }}
      >
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--dim)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 4 }}>
            {item?.kind === "analyzed"
              ? "Analysis details"
              : item?.kind === "builder"
                ? "Builder draft"
                : item?.kind === "cover_letter"
                  ? "Cover letter"
                  : "Résumé details"}
          </div>
          <h2
            style={{
              fontSize: 17,
              fontWeight: 700,
              letterSpacing: "-0.03em",
              color: "var(--text)",
              margin: 0,
              lineHeight: 1.25,
            }}
          >
            {loading ? "…" : notFound ? "Not found" : titleShort || "—"}
          </h2>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
          {shareTarget && !loading && !notFound ? (
            <ShareButton
              key={shareTarget.folder}
              folder={shareTarget.folder}
              pdfUrl={shareTarget.pdfUrl}
              userId={user?.id ?? null}
              renderHtml={shareTarget.render && item ? () => shareHtmlFor(item) : undefined}
              triggerStyle={{ height: 36, padding: "0 12px", borderRadius: "var(--radius, 8px)" }}
            />
          ) : null}
          <Button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            variant="outline"
            size="icon"
            style={{
              flexShrink: 0,
              fontSize: 18,
              lineHeight: 1,
            }}
          >
            ×
          </Button>
        </div>
      </div>

      <div ref={bodyRef} style={{ flex: 1, minHeight: 0, overflowY: "auto", WebkitOverflowScrolling: "touch", padding: "18px 18px 24px" }}>
        {loading && (
          <Skeleton className="mb-4 h-40 rounded-lg" />
        )}

        {!loading && notFound && (
          <p style={{ fontSize: 13, color: "var(--muted)", lineHeight: 1.55, margin: 0 }}>
            This résumé is not in your library. It may have been removed or the link is outdated.
          </p>
        )}

        {!loading && !notFound && item?.kind === "cover_letter" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ fontSize: 13, color: "var(--muted)", lineHeight: 1.6 }}>
              <span style={{ fontWeight: 600, color: "var(--text)" }}>{item.title}</span>
              <br />
              Saved {dateShort}
            </div>
            <a
              href={`/?view=cover-letter&cl=${encodeURIComponent(item.id)}`}
              style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 600, padding: "7px 14px", borderRadius: 8, background: "var(--accent)", color: "#fff", textDecoration: "none", width: "fit-content" }}
            >
              ✎ Open &amp; Edit
            </a>
            {onDeleteCoverLetter && (
              <button
                type="button"
                onClick={onDeleteCoverLetter}
                style={{ fontSize: 11, fontWeight: 600, padding: "6px 12px", borderRadius: 8, border: "1px solid rgba(248,113,113,0.4)", background: "transparent", color: "var(--red)", cursor: "pointer", width: "fit-content" }}
              >
                Delete cover letter
              </button>
            )}
          </div>
        )}

        {!loading && !notFound && item?.kind === "builder" && builder && (
          <BuilderDraftDetails
            title={item.title}
            updatedAt={dateShort}
            profileName={builder.data.profile?.name?.trim() || "—"}
            onOpenInBuilder={onOpenInBuilder}
            onDelete={onDeleteBuilder}
          />
        )}

        {!loading && !notFound && item?.kind === "analyzed" && analysis && (
          <AnalyzedDetails
            title={item.title}
            score={item.score}
            createdAt={dateShort}
            result={analysisJson}
            sourcePdfUrl={analysis?.sourcePdfUrl ?? (typeof analysisJson.sourcePdfUrl === "string" ? analysisJson.sourcePdfUrl : null)}
            sourceFilename={analysis?.sourceFilename ?? null}
            onOpenAnalysis={onOpenAnalysis}
            onExportPdf={onExportPdf}
            exportLabel={exportLabel}
            exportingPdf={exportingPdf}
            exportPdfError={exportPdfError}
            onTailorAnalysis={onTailorAnalysis}
            onEditInTemplateBuilder={onEditInTemplateBuilder}
          />
        )}

        {!loading && !notFound && item?.kind === "tailored" && meta && (
          <>
            {/* Résumé preview: the generated PDF when there is one, else the
                résumé text this match was scored on (match runs have no PDF). */}
            {pdfSrc ? (
              <div
                style={{
                  borderRadius: 10,
                  border: "1px solid var(--border)",
                  overflow: "hidden",
                  background: "var(--surface2)",
                  marginBottom: 18,
                  height: 680,
                }}
              >
                <iframe
                  title={`Preview: ${meta.company}`}
                  src={pdfSrc}
                  style={{ width: "100%", height: "100%", border: "none", display: "block" }}
                />
              </div>
            ) : resumeLines.length ? (
              <div
                data-testid="library-resume-text-preview"
                style={{
                  borderRadius: 10,
                  border: "1px solid var(--border)",
                  background: "var(--resume-paper-bg, #fff)",
                  color: "var(--resume-ink, #111827)",
                  padding: "18px 20px",
                  fontSize: 12,
                  lineHeight: 1.5,
                  maxHeight: 560,
                  overflowY: "auto",
                  marginBottom: 18,
                  boxShadow: "var(--shadow-card)",
                }}
              >
                {resumeLines.map((line, i) => (
                  <p key={`${i}-${line.slice(0, 24)}`} style={{ margin: i ? "5px 0 0" : 0, fontWeight: i ? 400 : 700, fontSize: i ? 12 : 15 }}>
                    {line}
                  </p>
                ))}
              </div>
            ) : (
              <div
                style={{
                  borderRadius: 10,
                  border: "1px solid var(--border)",
                  background: "var(--surface2)",
                  marginBottom: 18,
                  height: 120,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "var(--dim)",
                  fontSize: 13,
                }}
              >
                No PDF or résumé text saved for this run
              </div>
            )}

            <div style={{ margin: "0 0 18px", display: "grid", gap: 12 }}>
              {meta.score != null && (
                <MetaRow label="Match score" value={`${meta.score}/100`} valueTone={scoreBand(meta.score)} />
              )}
              <MetaRow label="Job" value={jobHeadline(meta.company, meta.role, meta.job_description)} />
              {meta.tex_path ? <MetaRow label="Template" value={templateLabelFromTexPath(meta.tex_path)} /> : null}
              <MetaRow label={pdfSrc ? "Generated" : "Scanned"} value={dateShort} />
            </div>

            {meta.verdict?.trim() ? (
              <SectionBlock title="Verdict">
                <p style={{ margin: 0, fontSize: 13, color: "var(--text)", lineHeight: 1.5 }}>{meta.verdict.trim()}</p>
              </SectionBlock>
            ) : null}

            {runs.length > 1 ? (
              <SectionBlock title={`Scans of this job (${runs.length})`}>
                <div style={{ borderRadius: 10, border: "1px solid var(--border)", overflow: "hidden" }}>
                  {runs.map((run, i) => {
                    const current = run.folder === meta.folder;
                    const who = resumeRunLabel(run.resume_doc);
                    return (
                      <button
                        key={run.folder}
                        type="button"
                        className="library-run-row"
                        aria-current={current ? "true" : undefined}
                        onClick={() => { if (!current) onSelectRun?.(run.folder); }}
                        style={{
                          display: "flex",
                          width: "100%",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 12,
                          padding: "10px 12px",
                          border: "none",
                          borderTop: i ? "1px solid var(--border)" : "none",
                          background: current ? "var(--accent-bg)" : "var(--surface2)",
                          color: "var(--text)",
                          fontSize: 13,
                          textAlign: "left",
                          cursor: current ? "default" : "pointer",
                          fontFamily: "inherit",
                        }}
                      >
                        <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {new Date(run.created_at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                          {who ? <span style={{ color: "var(--muted)" }}>{` · ${who.slice(0, 56)}`}</span> : null}
                        </span>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
                          <span style={{ fontWeight: 700 }}>{run.score != null ? `${run.score}/100` : "—"}</span>
                          <span style={{ fontSize: 11, fontWeight: 700, color: current ? "var(--dim)" : "var(--accent)", minWidth: 52, textAlign: "right" }}>
                            {current ? "Viewing" : "Open ›"}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </SectionBlock>
            ) : null}

            {jdText ? (
              <SectionBlock title="Job description">
                <p
                  style={{
                    margin: 0,
                    fontSize: 13,
                    color: "var(--text)",
                    lineHeight: 1.5,
                    whiteSpace: "pre-wrap",
                    ...(jdOpen ? {} : { display: "-webkit-box", WebkitLineClamp: 8, WebkitBoxOrient: "vertical" as const, overflow: "hidden" }),
                  }}
                >
                  {jdText}
                </p>
                <button
                  type="button"
                  onClick={() => setJdOpenFolder(jdOpen ? null : meta.folder)}
                  style={{ marginTop: 8, padding: 0, border: "none", background: "none", color: "var(--accent)", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}
                >
                  {jdOpen ? "Show less" : "Show full description"}
                </button>
              </SectionBlock>
            ) : null}

            {meta.criteria && meta.criteria.length > 0 && (
              <div style={{ marginBottom: 18 }}>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: "var(--dim)",
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                    marginBottom: 10,
                  }}
                >
                  Score breakdown
                </div>
                <div
                  style={{
                    borderRadius: 10,
                    border: "1px solid var(--border)",
                    background: "var(--surface2)",
                    overflow: "hidden",
                  }}
                >
                  {meta.criteria.map((c, i) => (
                    <div
                      key={`${c.name}-${i}`}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 12,
                        padding: "10px 12px",
                        borderTop: i ? "1px solid var(--border)" : "none",
                        fontSize: 13,
                      }}
                    >
                      <span style={{ color: "var(--text)", fontWeight: 500 }}>{c.name}</span>
                      <span style={{ fontWeight: 700, color: "var(--text)", letterSpacing: "-0.02em" }}>
                        {criterionDisplayScore(c.score)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 16 }}>
              {pdfSrc ? (
                <a
                  href={pdfSrc}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    width: "100%",
                    padding: "11px 16px",
                    fontSize: 13,
                    fontWeight: 600,
                    borderRadius: "var(--radius-lg, 12px)",
                    border: "none",
                    background: "var(--accent)",
                    color: "#fff",
                    textDecoration: "none",
                    fontFamily: "inherit",
                    letterSpacing: "-0.02em",
                  }}
                >
                  <svg width="14" height="14" viewBox="0 0 13 13" fill="none" aria-hidden>
                    <path d="M6.5 2v7M3.5 6.5l3 3 3-3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M2 11h9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                  </svg>
                  Download PDF
                </a>
              ) : null}
              <Button
                type="button"
                onClick={onTailorNewJob}
                variant="outline"
                size="lg"
                style={{
                  width: "100%",
                }}
              >
                Tailor for a new job
              </Button>
            </div>

            <ResumePublicLinkSettings folder={meta.folder} userId={user?.id ?? null} />
          </>
        )}
      </div>
    </aside>
  );
}

function BuilderDraftDetails({
  title,
  updatedAt,
  profileName,
  onOpenInBuilder,
  onDelete,
}: {
  title: string;
  updatedAt: string;
  profileName: string;
  onOpenInBuilder: () => void;
  onDelete: () => void;
}) {
  return (
    <>
      <div
        style={{
          borderRadius: 12,
          border: "1px solid var(--border)",
          background: "var(--surface2)",
          padding: 14,
          marginBottom: 16,
        }}
      >
        <Badge variant="secondary" style={{ marginBottom: 10 }}>Template Builder</Badge>
        <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: "var(--text)", lineHeight: 1.3 }}>{title}</h3>
        <p style={{ margin: "5px 0 0", fontSize: 12, color: "var(--muted)" }}>Last updated {updatedAt}</p>
      </div>

      <div style={{ marginBottom: 18, display: "grid", gap: 12 }}>
        <MetaRow label="Name on résumé" value={profileName} />
        <MetaRow label="Type" value="Editable builder draft" />
      </div>

      <p style={{ fontSize: 13, color: "var(--muted)", lineHeight: 1.55, margin: "0 0 16px" }}>
        Opens in Template Builder with your saved sections, entries, and style. Download PDF from the builder when you are ready.
      </p>

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <Button type="button" onClick={onOpenInBuilder} size="lg" style={{ width: "100%" }}>
          Open in Builder
        </Button>
        <Button type="button" onClick={onDelete} variant="outline" size="lg" style={{ width: "100%", color: "var(--red)" }}>
          Delete from Hub
        </Button>
      </div>
    </>
  );
}

function AnalyzedDetails({
  title,
  score,
  createdAt,
  result,
  sourcePdfUrl,
  sourceFilename,
  onOpenAnalysis,
  onExportPdf,
  exportingPdf = false,
  exportPdfError = null,
  onTailorAnalysis,
  onEditInTemplateBuilder,
  exportLabel = "Download PDF",
}: {
  exportLabel?: string;
  title: string;
  score: number | null;
  createdAt: string;
  result: Record<string, unknown>;
  sourcePdfUrl?: string | null;
  sourceFilename?: string | null;
  onOpenAnalysis: () => void;
  onExportPdf: () => void;
  exportingPdf?: boolean;
  exportPdfError?: string | null;
  onTailorAnalysis: () => void;
  onEditInTemplateBuilder: () => void;
}) {
  const topIssues = listFromJson(result.topIssues).slice(0, 3);
  const topStrengths = listFromJson(result.topStrengths).slice(0, 3);
  const categoryScores =
    result.categoryScores && typeof result.categoryScores === "object"
      ? result.categoryScores as Record<string, unknown>
      : {};
  const extractedText = typeof result.extractedText === "string" ? result.extractedText.trim() : "";
  const previewLines = extractedText.split(/\n+/).map((line) => line.trim()).filter(Boolean).slice(0, 60);

  return (
    <>
      <div
        style={{
          borderRadius: 12,
          border: "1px solid var(--border)",
          background: "var(--surface2)",
          padding: 14,
          marginBottom: 16,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 12 }}>
          <Badge variant="secondary">Analyzed</Badge>
          {score != null && (
            <Badge variant={score >= 70 ? "secondary" : score >= 55 ? "outline" : "destructive"}>
              {score}/100
            </Badge>
          )}
        </div>
        <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: "var(--text)", lineHeight: 1.3 }}>{title}</h3>
        <p style={{ margin: "5px 0 0", fontSize: 12, color: "var(--muted)" }}>Saved {createdAt}</p>
      </div>

      {Object.keys(categoryScores).length > 0 && (
        <SectionBlock title="Category scores">
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {Object.entries(categoryScores).slice(0, 8).map(([key, raw]) => {
              const n = typeof raw === "number" ? raw : Number(raw);
              return (
                <div key={key} style={{ borderRadius: 10, border: "1px solid var(--border)", padding: "8px 9px", background: "var(--surface2)" }}>
                  <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 3 }}>{categoryLabel(key)}</div>
                  <div style={{ fontSize: 16, fontWeight: 800, color: Number.isFinite(n) ? scoreTone(n) : "var(--text)" }}>
                    {Number.isFinite(n) ? Math.round(n) : "—"}
                  </div>
                </div>
              );
            })}
          </div>
        </SectionBlock>
      )}

      {topIssues.length > 0 && (
        <SectionBlock title="Top issues">
          <div style={{ display: "grid", gap: 8 }}>
            {topIssues.map((issue, i) => (
              <div key={`${issue}-${i}`} style={{ fontSize: 13, color: "var(--text)", lineHeight: 1.45, display: "flex", gap: 8 }}>
                <span style={{ color: "var(--amber)", fontWeight: 800 }}>•</span>
                <span>{issue}</span>
              </div>
            ))}
          </div>
        </SectionBlock>
      )}

      {topStrengths.length > 0 && (
        <SectionBlock title="Strengths">
          <div style={{ display: "grid", gap: 8 }}>
            {topStrengths.map((strength, i) => (
              <div key={`${strength}-${i}`} style={{ fontSize: 13, color: "var(--text)", lineHeight: 1.45, display: "flex", gap: 8 }}>
                <span style={{ color: "var(--green)", fontWeight: 800 }}>•</span>
                <span>{strength}</span>
              </div>
            ))}
          </div>
        </SectionBlock>
      )}

      {sourcePdfUrl ? (
        <SectionBlock title="Uploaded PDF">
          {sourceFilename ? (
            <p style={{ margin: "0 0 8px", fontSize: 12, color: "var(--muted)" }}>{sourceFilename}</p>
          ) : null}
          <div style={{ border: "1px solid var(--border)", borderRadius: 10, overflow: "hidden", marginBottom: 10 }}>
            <iframe
              title="Analyzed résumé PDF"
              src={sourcePdfUrl.startsWith("http") ? sourcePdfUrl : apiUrl(sourcePdfUrl.startsWith("/") ? sourcePdfUrl : `/${sourcePdfUrl}`)}
              style={{ width: "100%", height: 640, border: "none", display: "block" }}
            />
          </div>
          <a
            href={sourcePdfUrl.startsWith("http") ? sourcePdfUrl : apiUrl(sourcePdfUrl.startsWith("/") ? sourcePdfUrl : `/${sourcePdfUrl}`)}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: "100%",
              padding: "10px 14px",
              borderRadius: 10,
              border: "1px solid var(--border-h)",
              background: "var(--surface3)",
              color: "var(--text)",
              textDecoration: "none",
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            Download original PDF
          </a>
        </SectionBlock>
      ) : null}

      <SectionBlock title="Live resume preview">
        <div
          style={{
            borderRadius: 10,
            border: "1px solid var(--border)",
            background: "var(--resume-paper-bg, #fff)",
            color: "var(--resume-ink, #111827)",
            padding: "14px 16px",
            fontSize: 11,
            lineHeight: 1.45,
            maxHeight: 480,
            overflowY: "auto",
            boxShadow: "var(--shadow-card)",
          }}
        >
          {previewLines.length ? previewLines.map((line, i) => (
            <p key={`${line}-${i}`} style={{ margin: i ? "5px 0 0" : 0 }}>{line}</p>
          )) : (
            <p style={{ margin: 0, color: "var(--muted)" }}>No extracted text snapshot stored for this analysis.</p>
          )}
        </div>
      </SectionBlock>

      <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 16 }}>
        <Button type="button" onClick={onOpenAnalysis} size="lg" style={{ width: "100%" }}>
          Open analysis
        </Button>
        <Button type="button" onClick={onEditInTemplateBuilder} variant="outline" size="lg" style={{ width: "100%" }}>
          Edit in Template Builder
        </Button>
        <Button type="button" onClick={onTailorAnalysis} variant="outline" size="lg" style={{ width: "100%" }}>
          Tailor to a job
        </Button>
        <Button type="button" onClick={onExportPdf} disabled={exportingPdf} variant="outline" size="lg" style={{ width: "100%" }}>
          {exportingPdf ? "Exporting…" : exportLabel}
        </Button>
      </div>

      {exportPdfError ? (
        <p style={{ margin: 0, fontSize: 12, color: "var(--red)", lineHeight: 1.5 }}>
          {exportPdfError}
        </p>
      ) : null}
    </>
  );
}

function SectionBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section style={{ marginBottom: 18 }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: "var(--dim)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 10 }}>
        {title}
      </div>
      {children}
    </section>
  );
}

function listFromJson(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => {
    if (typeof item === "string") return item.trim();
    if (!item || typeof item !== "object") return "";
    const obj = item as Record<string, unknown>;
    for (const key of ["issue", "title", "description", "whyItMatters", "suggestion"]) {
      const v = obj[key];
      if (typeof v === "string" && v.trim()) return v.trim();
    }
    return "";
  }).filter(Boolean);
}

function categoryLabel(key: string): string {
  const labels: Record<string, string> = {
    readability: "Readability",
    atsCompatibility: "ATS",
    jobMatch: "Job match",
    achievementQuality: "Achievement",
    quantification: "Metrics",
    sectionStructure: "Structure",
    languageQuality: "Language",
    technicalBranding: "Field signals",
  };
  return labels[key] ?? key.replace(/([A-Z])/g, " $1").replace(/^./, c => c.toUpperCase());
}

function scoreTone(score: number): string {
  if (score >= 70) return "var(--green)";
  if (score >= 55) return "var(--amber)";
  return "var(--red)";
}

function abbrevRole(role: string): string {
  const t = role.trim();
  if (t.length <= 24) return t;
  const words = t.split(/\s+/);
  if (words.length >= 2 && words[0].length <= 12) {
    return `${words[0]} ${words[1]}`.length <= 26 ? `${words[0]} ${words[1]}` : words[0];
  }
  return `${t.slice(0, 21)}…`;
}

function MetaRow({
  label,
  value,
  valueTone,
}: {
  label: string;
  value: string;
  valueTone?: "strong" | "mid" | "weak";
}) {
  const color =
    valueTone === "strong" ? "var(--green)"
      : valueTone === "mid" ? "var(--amber)"
        : valueTone === "weak" ? "var(--red)"
          : "var(--text)";
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
      <span style={{ fontSize: 12, fontWeight: 600, color: "var(--muted)" }}>{label}</span>
      <span style={{ fontSize: 13, fontWeight: 600, color, textAlign: "right", maxWidth: "62%", lineHeight: 1.35 }}>
        {value}
      </span>
    </div>
  );
}
