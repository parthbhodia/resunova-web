"use client";
import React, { useState, useCallback, useRef, useEffect, useLayoutEffect, useId, useMemo, type CSSProperties, type ReactNode } from "react";
import { tailorHref } from "@/lib/tailorRoute";
import Link from "next/link";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import dynamic from "next/dynamic";
import type { GenerationResult, SSEEvent, RatingsData, DiffLine, Source, ChangeRationale, ParsedSection } from "@/lib/types";
import { normalizeConfirmedFacts } from "@/lib/tailorConfirmFacts";
import {
  collectAppliedTools,
  entryPathForNewBullet,
  factsForRequest,
  guessSkillCategory,
  groupToolsByCategory,
  guidanceNotes,
  hasSkillsSection,
  toolsNotListed,
  type FixGuidance,
} from "@/lib/tailorFixInput";
import {
  attachAggressiveRoleTitle,
  defensibleRoleTitle,
  effectiveExperienceRole,
  experienceHeaderLine,
  pickExperienceIndex,
  titlesEqual,
} from "@/lib/experienceTitle";
import { buildResumeFileStem } from "@/lib/resumeFileName";
import { saveTailorMatchToLibrary, tailorMatchFolder } from "@/lib/tailorAnalyzeLibrary";
import { loadBuilderDraftForTab as loadDraft, patchBuilderDraft as saveDraft } from "@/lib/builderDraft";
import { saveBlobAsDownload } from "@/lib/saveBlobDownload";
import { emptySuggestionsSnapshot } from "@/lib/suggestionsSnapshot";
import {
  emptyGenerationResult,
  tailorResumeFromGenerated,
  tailorResumeForJob,
  tailorResumeLayer,
  type TailorJobFields,
  type TailorJobTarget,
  type TailorResumeDoc,
} from "@/lib/tailorJobTarget";
import { tailorJobIsCurrent, useTailorWorkspaceStore } from "@/store/tailorWorkspaceStore";
import { useTailorJobSwitcher } from "@/hooks/useTailorJobSwitcher";
import { Field, InfoTip, StepCard } from "@/components/builder/BuilderFields";
import TailorJobTabs from "@/components/tailor/TailorJobTabs";
import { resolveIntentJobRedirect } from "@/lib/tailorIntentRedirect";
import { consumeExtensionJobHandoff } from "@/lib/extensionHandoff";
import { accentCardBorder } from "@/lib/accentCardBorder";
import { getBaseResumeBanner } from "@/lib/libraryFolderLabel";
import { apiUrl, isResumeUploadFile, parseJsonOrThrow, scoreColor } from "@/lib/utils";
import { toUserFriendlyErrorMessage, messageForNonJsonApiFailure } from "@/lib/userFriendlyError";
import { ApiErrorBanner } from "@/components/ApiErrorBanner";
import { Button } from "@/components/ui/button";
import { upsertResume, getSupabaseClient, upsertUserProfile, fetchAnalysisById } from "@/lib/supabase";
import { startAnalyzeAndOpen } from "@/lib/analyzeRun";
import { rescoreAnalysisId, rescoreBodyHasScore, rescoreBodyToOutcome } from "@/lib/rescoreOutcome";
import { TAILOR_PREFILL_JD, TAILOR_PREFILL_COMPANY, TAILOR_PREFILL_ROLE } from "@/lib/tailorPrefill";
import type { User } from "@supabase/supabase-js";
import {
  DEFAULT_REFERENCE_FOLDER,
  distinctStyleTemplates,
  hasMultipleStyleTemplates,
  isValidResumeStyleFolder,
} from "@/lib/resumeTemplates";
import {
  loadProfile,
  saveProfile,
  mergeProfilePreferEmpty,
  getProfileAutofillFromUpload,
  setProfileAutofillFromUpload,
} from "@/lib/profileStorage";
import { extractProfileHintsFromResumeText } from "@/lib/profileFromResumeText";
import {
  resumeLineMatchesSuggestionOriginal,
  resumeLineMatchesAcceptedSuggestionHighlight,
  computeCombinedMatchTextByLineIndex,
} from "@/lib/suggestionResumeMatch";
import {
  gapFixTargetBulletIndices,
  gapFixTargetBulletMap,
  matchOriginalToBulletIndex,
  applyFieldOverridesToStructured,
  findAppliedBulletIndex,
  findTermBulletIndex,
  patchStructuredWithOverrides,
  resolveBulletIndexForGapFix,
  synthesizeProfileWithBulletOverrides,
  applyBulletOverrides,
  type LiveBulletItem,
} from "@/lib/resumeBulletMatch";
import {
  applyAddressedGapsToRatings,
  applyOptimisticGapAddressed,
  isGapAddressed,
  makeStableGapId,
  mergeRescorePreservingAddressedGaps,
  remapLineOverrides,
  suggestionsWithDrafts,
} from "@/lib/tailorGapFix";
import { addSkillsToStructured, skillCategoryOptions } from "@/lib/addSkillsToStructured";
import { mergeGapFixSuggestions } from "@/lib/gapFixAppendDelta";
import { addedSummarySentence, appendSummarySentence, splitSummarySuggestion, withoutSummarySentence } from "@/lib/summarySentence";
import { collectUnaddressedGaps, countGaps, batchGapName, batchGapNotes, planQueueRuns, keepFirstRewritePerBullet, suggestionIsUsable, inventedBulletPermission, appendBulletLine } from "@/lib/fixEverything";
import { tailorResultHeadline } from "@/lib/tailorResultHeadline";
import { gapFixEmptyError, withOneRetryOnFailure, gapFixFailureIsFinal } from "@/lib/gapFixEmptyReason";
import { getFixAllAutoApply, setFixAllAutoApply } from "@/lib/fixEverythingPrefs";
import { prefillPrepFromTailor } from "@/lib/interviewPrepLaunch";
import type { AddressedGapAction } from "@/lib/types";
import { mergeAnalyzeApiJson } from "@/lib/mergeAnalyzeApiJson";
import { RN_BUILDER_LAYOUT_ONLY_KEY } from "@/lib/resumeTemplateStudioPrefs";
import { handOffForTemplateChange } from "@/lib/tailorTemplateHandoff";
import { useSuggestionsStore } from "@/store/suggestionsStore";
import type { StructuredResume } from "@/store/resumeAnalyzeStore";
import { normalizeStructuredResume } from "@/store/resumeAnalyzeStore";
import {
  isStructuredTooSparseForFlatText,
  isStructuredUsable,
} from "@/components/AnalyzeLiveResumeBody";
import {
  PRIORITY_BG,
  PRIORITY_COLOR,
  PRIORITY_STRIPE,
  priorityLabel,
  stripeStyleForPriority,
} from "@/lib/suggestionPriorityStyles";
import { useUploadResume } from "@/hooks/useUploadResume";
import { useSignInDialog } from "@/components/SignInDialog";
import {
  nameAndSubtitleLineIndices,
  isPlaceholderResumeHeaderLine,
  dedupeRepeatedLeadingResumeHeader,
  stripBareLocationSuffixFromNameLine,
  isBareLocationLabelLine,
} from "@/lib/resumePreviewNameLine";

import ScoreRing    from "./ScoreRing";
import MatchBreakdownCards from "./MatchBreakdownCards";
import { TailorMatchSidebar, TailorMatchDetail } from "./DetailedRatingsView";
import TailorRecentJobs from "./TailorRecentJobs";
import TailorResumeHistoryPicker from "./TailorResumeHistoryPicker";
import TailorPreviewPane from "./TailorPreviewPane";
import TailorAnalyzingLoader from "./TailorAnalyzingLoader";
import { createTipRotation, useRotatingTip, LOADER_TIP_INTERVAL_MS } from "./useRotatingTip";
import CategoryFixPanel from "./CategoryFixPanel";
import { isDetailedRatings } from "@/lib/types";
import type { DetailedRatingItem } from "@/lib/types";
import DiffView     from "./DiffView";
import SourcesPanel from "./SourcesPanel";
import AtsPanel, { normalizeAtsResult, type AtsResult } from "./AtsPanel";

import ResumePublicLinkSettings from "./ResumePublicLinkSettings";
import {
  LandingPreviewStyles,
  VariantC,
} from "@/components/LandingFeatureShowcase";
import { useAppShellSidebar } from "@/contexts/AppShellSidebarContext";
import { ScanFeedbackToast, useScanToast } from "@/components/ScanFeedbackToast";
import {
  FeedbackToastCard,
  feedbackToastMeta,
} from "@/components/FeedbackToastCard";
import { TailorSaveStatusPill, TailorSaveToast, useTailorSaveStatus } from "@/components/TailorSaveStatus";
import { deriveResumeChanges, type ResumeChange } from "@/lib/tailorChangeLog";
import { TailorQueuePanel } from "@/components/tailor/TailorQueuePanel";
import { TailorSkillsFollowUp, mergeSkillsFollowUp, type SkillsFollowUp } from "@/components/tailor/TailorSkillsFollowUp";
import { normalizeQueueName, type QueueItem } from "@/lib/tailorWorkQueue";
import type { FixSuggestion } from "@/components/tailor/TailorFixExpansion";
import { TailoringModeModal, TailoringModeSelector } from "@/components/TailoringModeModal";
import {
  DEFAULT_TAILORING_MODE,
  fetchTailoringMode,
  getCachedTailoringMode,
  resolveTailoringMode,
  saveTailoringMode,
  type TailoringMode,
} from "@/lib/tailoringMode";
import { applyBulletOpToStructured, remapOverlayPaths, removeBulletByText, type StructuredBulletOp } from "@/lib/structuredBulletOps";
import { structuredToPlainText } from "@/lib/structuredResumeText";
import { appendEducation } from "@/lib/educationEntry";
import { removeSkill } from "@/lib/skillsEntry";
import type { StructuredResumeEducation } from "@/store/resumeAnalyzeStore";
import { apiFetch } from "@/lib/apiClient";
import { trackEvent } from "@/lib/analytics";

const TailoredPdfPreview = dynamic(
  () => import("@/components/TailoredPdfPreview"),
  { ssr: false, loading: () => <div style={{ padding: 24, color: "var(--muted)", fontSize: 12 }}>Loading preview…</div> },
);


type Suggestion = {
  id: string;
  section: string;
  original: string;
  suggested: string;
  reason: string;
  priority: "high" | "medium" | "low";
};

/** Rotating coach lines while "Analyze & get suggestions" runs (Resume Builder). */
const SUGGEST_LOADER_TIPS = [
  "Matching bullets to keywords from the posting…",
  "Looking for vague metrics and weak verbs…",
  "Checking impact lines vs plain responsibilities…",
  "Spotting gaps between your story and this role…",
  "Prioritizing what recruiters skim in the first pass…",
] as const;

/** Rotating coach lines while "Generate tailored PDF" runs (Resume Builder). */
const GENERATE_LOADER_TIPS = [
  "Tailoring your experience to this job posting…",
  "Applying your template layout and ATS structure…",
  "Strengthening bullets with role-specific keywords…",
  "Compiling LaTeX to a print-ready PDF…",
  "Scoring how well your résumé matches the role…",
] as const;

/** Rotating coach lines while a résumé file is uploaded and text is extracted. */
const UPLOAD_LOADER_TIPS = [
  "PDF and Word (.docx) both work — we pull plain text for tailoring.",
  "Clean, selectable text scans better than image-only PDFs.",
  "We keep your file on this device until you generate a tailored version.",
  "Headings and bullet order help the coach match suggestions to sections.",
  "After upload, you can merge contact fields into Profile in one click.",
] as const;

/** Accent swatches — template "Customize preview" (preview chrome only; PDF uses LaTeX template). */
const CUSTOMIZE_ACCENT_SWATCHES: { id: string; hex: string }[] = [
  { id: "ink", hex: "#0f172a" },
  { id: "navy", hex: "#1e3a5f" },
  { id: "blue", hex: "#1d4ed8" },
  { id: "purple", hex: "#6d28d9" },
  { id: "orange", hex: "#ea580c" },
];

/** Labels for Profile keys when we merge from résumé extract */
const PROFILE_FIELD_LABELS: Record<string, string> = {
  displayName: "Display name",
  tagline: "Subtitle",
  email: "Email",
  phone: "Phone",
  linkedin: "LinkedIn",
  portfolio: "Portfolio / GitHub",
  headline: "Headline",
  roles: "Target roles",
  locations: "Locations",
  school: "School",
  degree: "Degree",
  graduation: "Graduation",
  gpa: "GPA",
};

function extractJdKeywords(jdText: string): string[] {
  const STOP = new Set([
    "the","and","or","for","with","that","this","will","have","from","they",
    "your","our","are","been","can","has","its","not","but","you","all","any",
    "may","some","such","use","used","using","must","also","well","very","more",
    "most","than","each","into","about","other","their","which","when","what",
    "how","who","where","why","able","need","work","team","role","join","help",
    "make","both","then","there","these","those","would","could","should","shall",
    "being","having","doing","made","take","come","became","strong","experience",
    "including","required","preferred","position","years","skills","ability",
    "knowledge","understanding","familiar","working","across","within","ensure",
    "support","manage","build","design","develop","data",
  ]);
  const seen = new Map<string, string>();
  const re = /\b([A-Z][A-Za-z0-9+#.]*(?:[-\/][A-Za-z0-9+#.]+)*|[a-z]{3,}(?:\.js|\.ts|\.py)?)\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(jdText)) !== null) {
    const w = m[1];
    if (w.length < 2 || STOP.has(w.toLowerCase())) continue;
    const k = w.toLowerCase();
    if (!seen.has(k)) seen.set(k, w);
  }
  return [...seen.values()].sort((a, b) => b.length - a.length);
}

const EMPTY_RESULT: GenerationResult = emptyGenerationResult();

/** Resolved PDF URL + folder after a successful `generate()` stream (for save/download UX). */
type GeneratePdfOutcome = { pdfUrl: string; folder: string | null };

/** Fetch PDF as a blob and trigger a file download (same-origin / CORS permitting). */
async function fetchPdfAsDownload(url: string, downloadBaseName: string): Promise<void> {
  const res = await fetch(url, { credentials: "include", mode: "cors" });
  if (!res.ok) throw new Error(`PDF fetch failed (${res.status})`);
  const blob = await res.blob();
  const safe = (downloadBaseName || "resume").replace(/[^\w.-]+/g, "_").slice(0, 80) || "resume";
  saveBlobAsDownload(blob, `${safe}.pdf`);
}

const BUILDER_SESSION_KEY = "builderSession";

/** Survives sidebar view switches (ResumeBuilder unmounts when leaving ?view=builder). */
type BuilderSessionV1 = {
  v: 1;
  candidateProfile: string | null;
  uploadedFileName: string | null;
  /** Base64 data URL of the original uploaded PDF — persisted so preview survives page refresh. */
  uploadedPdfDataUrl?: string | null;
  baseFolder: string | null;
  studioHandoff: boolean;
  suggestions: Suggestion[] | null;
  suggestSummary: string;
  strategicTips: string[];
  interviewQuestions: string[];
  acceptedSuggestionIds: string[];
  rejectedSuggestionIds: string[];
  result: GenerationResult | null;
  /** Web research digest from GET suggestions (reused for PDF — no second search). */
  suggestResearchDigest: string;
  suggestResearchQueries: string[];
  suggestResearchSources: { title: string | null; url: string }[];
  /** Structured resume from the upload step — persisted so the Tailor preview
   *  renders from typed fields after a reload (refs reset; candidateProfile is
   *  restored, so without this the preview falls back to text-parsing). */
  structuredUpload?: { profile: string; structured: StructuredResume } | null;
};

function parseStrategicTips(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((t): t is string => typeof t === "string" && t.trim().length >= 24)
    .map(t => t.trim())
    .slice(0, 4);
}

function parseInterviewQuestions(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((q): q is string => typeof q === "string" && q.trim().length >= 15)
    .map(q => q.trim())
    .slice(0, 8);
}

function isSuggestionRecord(x: unknown): x is Suggestion {
  if (!x || typeof x !== "object") return false;
  const o = x as Record<string, unknown>;
  return (
    typeof o.id === "string" &&
    typeof o.original === "string" &&
    typeof o.suggested === "string" &&
    typeof o.reason === "string" &&
    typeof o.section === "string" &&
    (o.priority === "high" || o.priority === "medium" || o.priority === "low")
  );
}

function parseResultFromDraft(x: unknown): GenerationResult | null {
  if (!x || typeof x !== "object") return null;
  const r = x as Partial<GenerationResult>;
  return {
    ...EMPTY_RESULT,
    folder: r.folder ?? null,
    baseFolder: r.baseFolder ?? null,
    baseLoaded: r.baseLoaded ?? null,
    texPath: r.texPath ?? null,
    pdfUrl: typeof r.pdfUrl === "string" ? r.pdfUrl : null,
    ratings: r.ratings ?? null,
    diff: Array.isArray(r.diff) ? r.diff : [],
    adds: typeof r.adds === "number" ? r.adds : 0,
    removes: typeof r.removes === "number" ? r.removes : 0,
    rationales: Array.isArray(r.rationales) ? r.rationales : [],
    sources: Array.isArray(r.sources) ? r.sources : [],
    latexPreview: typeof r.latexPreview === "string" ? r.latexPreview : "",
    status: typeof r.status === "string" ? r.status : "",
  };
}

function parseBuilderSessionFromDraft(d: Record<string, unknown>): BuilderSessionV1 | null {
  const raw = d[BUILDER_SESSION_KEY];
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (o.v !== 1) return null;

  let suggestions: Suggestion[] | null = null;
  if (o.suggestions === null) suggestions = null;
  else if (Array.isArray(o.suggestions)) {
    const list = o.suggestions.filter(isSuggestionRecord);
    suggestions = list.length ? list : null;
  }

  const acceptedSuggestionIds = Array.isArray(o.acceptedSuggestionIds)
    ? o.acceptedSuggestionIds.filter((x): x is string => typeof x === "string")
    : [];
  const rejectedSuggestionIds = Array.isArray(o.rejectedSuggestionIds)
    ? o.rejectedSuggestionIds.filter((x): x is string => typeof x === "string")
    : [];

  const suggestResearchSourcesParsed = Array.isArray(o.suggestResearchSources)
    ? o.suggestResearchSources.filter(
        (s): s is { title?: string | null; url: string } =>
          s && typeof s === "object" && typeof (s as { url?: unknown }).url === "string",
      ).map(s => ({ title: typeof (s as { title?: unknown }).title === "string" ? (s as { title: string }).title : null, url: s.url }))
    : [];

  return {
    v: 1,
    candidateProfile: typeof o.candidateProfile === "string" ? o.candidateProfile : null,
    uploadedFileName: typeof o.uploadedFileName === "string" ? o.uploadedFileName : null,
    uploadedPdfDataUrl: typeof o.uploadedPdfDataUrl === "string" ? o.uploadedPdfDataUrl : null,
    baseFolder: typeof o.baseFolder === "string" ? o.baseFolder : null,
    studioHandoff: o.studioHandoff === true,
    suggestions,
    suggestSummary: typeof o.suggestSummary === "string" ? o.suggestSummary : "",
    strategicTips: Array.isArray(o.strategicTips)
      ? o.strategicTips.filter((t): t is string => typeof t === "string" && t.trim().length > 0).slice(0, 4)
      : [],
    interviewQuestions: Array.isArray(o.interviewQuestions)
      ? o.interviewQuestions.filter((q): q is string => typeof q === "string" && q.trim().length > 0).slice(0, 8)
      : [],
    acceptedSuggestionIds,
    rejectedSuggestionIds,
    result: parseResultFromDraft(o.result),
    suggestResearchDigest: typeof o.suggestResearchDigest === "string" ? o.suggestResearchDigest : "",
    suggestResearchQueries: Array.isArray(o.suggestResearchQueries)
      ? o.suggestResearchQueries.filter((x): x is string => typeof x === "string")
      : [],
    suggestResearchSources: suggestResearchSourcesParsed,
    structuredUpload:
      o.structuredUpload
      && typeof o.structuredUpload === "object"
      && typeof (o.structuredUpload as { profile?: unknown }).profile === "string"
      && (o.structuredUpload as { structured?: unknown }).structured
        ? (o.structuredUpload as { profile: string; structured: StructuredResume })
        : null,
  };
}

function saveBuilderSessionToDraft(session: BuilderSessionV1) {
  const ok = saveDraft({ [BUILDER_SESSION_KEY]: session });
  if (ok) return;
  const slim: BuilderSessionV1 = {
    ...session,
    result: session.result ? { ...session.result, latexPreview: "" } : null,
  };
  if (!saveDraft({ [BUILDER_SESSION_KEY]: slim })) {
    console.warn("Could not save the builder session in this browser.");
  }
}

type TailorAbortKind = "scan" | "suggest" | "generate" | "rescore";
type TailorAbortSlot = Partial<Record<TailorAbortKind, AbortController>>;
const TAILOR_JOB_ABORTS = new Map<string, TailorAbortSlot>();

function takeJobAbort(map: Map<string, TailorAbortSlot>, jobId: string, kind: TailorAbortKind): AbortController {
  const slot = map.get(jobId) ?? {};
  slot[kind]?.abort();
  const ac = new AbortController();
  slot[kind] = ac;
  map.set(jobId, slot);
  return ac;
}

const NO_RESUME: TailorResumeDoc = { candidateProfile: null, structuredUpload: null };

/** An education entry is about the person, so every copy of the résumé gets it. */
function withEducation(doc: TailorResumeDoc, entry: StructuredResumeEducation): TailorResumeDoc {
  if (!doc.structuredUpload) return doc;
  const structured = appendEducation(doc.structuredUpload.structured, entry);
  const profile = structuredToPlainText(structured) || doc.structuredUpload.profile;
  return { candidateProfile: profile, structuredUpload: { profile, structured } };
}

function clearTailorJobResult(jobId: string) {
  if (!jobId) return;
  useTailorWorkspaceStore.getState().patch(jobId, { result: null, preview: "" });
}

function abortTailorJob(map: Map<string, TailorAbortSlot>, jobId: string) {
  const slot = map.get(jobId);
  if (!slot) return;
  for (const ac of Object.values(slot)) ac?.abort();
  map.delete(jobId);
}

function jobAbortIsCurrent(map: Map<string, TailorAbortSlot>, jobId: string, kind: TailorAbortKind, ac: AbortController): boolean {
  return map.get(jobId)?.[kind] === ac;
}

function releaseJobAbort(map: Map<string, TailorAbortSlot>, jobId: string, kind: TailorAbortKind, ac: AbortController) {
  const slot = map.get(jobId);
  if (slot?.[kind] === ac) delete slot[kind];
}

export default function ResumeBuilder({
  initialBaseFolder,
  queueUi = false,
}: {
  initialBaseFolder?: string | null;
  /** /tailor-2 redesign: mount the work-queue panel (scoreboard + one queue)
   *  atop the results workspace. The legacy surfaces stay below it as the
   *  evidence layer while the redesign is validated; default (false) is
   *  byte-identical to the live Tailor. */
  queueUi?: boolean;
} = {}) {
  const router = useRouter();
  const { openSignIn } = useSignInDialog();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const draft0: Record<string, unknown> = loadDraft();
  const builderSession0 = parseBuilderSessionFromDraft(draft0);
  const [company,    setCompanyRaw]    = useState<string>(String(draft0.company ?? ""));
  const [role,       setRoleRaw]       = useState<string>(String(draft0.role ?? ""));
  const [jd,         setJdRaw]         = useState<string>(String(draft0.jd ?? ""));
  const [jobUrl,     setJobUrlRaw]     = useState<string>(String(draft0.jobUrl ?? ""));
  const model = (process.env.NEXT_PUBLIC_GEMINI_FLASH_MODEL ?? "").trim() || "gemini-2.5-flash-lite";
  const [baseFolder, setBaseFolder] = useState<string | null>(() => {
    const fromUrl = (initialBaseFolder ?? "").trim() || null;
    if (fromUrl) return fromUrl;
    const fromSession = builderSession0?.baseFolder?.trim() || null;
    return fromSession;
  });
  // Wrap setters to also persist to sessionStorage
  const setCompany = (v: string) => {
    setCompanyRaw(v);
    saveDraft({ company: v });
    const id = useTailorWorkspaceStore.getState().activeId;
    if (id) useTailorWorkspaceStore.getState().patch(id, { company: v });
  };
  const setRole = (v: string) => {
    setRoleRaw(v);
    saveDraft({ role: v });
    const id = useTailorWorkspaceStore.getState().activeId;
    if (id) useTailorWorkspaceStore.getState().patch(id, { role: v });
  };
  const setJd = (v: string) => {
    setJdRaw(v);
    saveDraft({ jd: v });
    const id = useTailorWorkspaceStore.getState().activeId;
    if (id) useTailorWorkspaceStore.getState().patch(id, { jd: v });
  };
  const setJobUrl = (v: string) => {
    setJobUrlRaw(v);
    saveDraft({ jobUrl: v });
    const id = useTailorWorkspaceStore.getState().activeId;
    if (id) useTailorWorkspaceStore.getState().patch(id, { jobUrl: v });
  };

  const [generating, setGenerating] = useState(false);
  const [statusMsg,  setStatusMsg]  = useState("");
  const [result,     setResult]     = useState<GenerationResult | null>(() => builderSession0?.result ?? null);
  const appShellSidebar = useAppShellSidebar();
  const { scanMeta, handleScanResponse, handleScanError, clearScanMeta } = useScanToast();
  const saveStatus = useTailorSaveStatus();
  // Tailoring intensity (honest | aggressive). null = user never chose — the
  // one-time explainer modal fires on the first analyze, then persists to
  // user_profiles.tailoring_mode (migration 036) + localStorage cache.
  const [tailoringMode, setTailoringMode] = useState<TailoringMode | null>(() => getCachedTailoringMode());
  const [showTailoringModal, setShowTailoringModal] = useState(false);
  const pendingAnalyzeAfterModeRef = useRef(false);
  const handleAnalyzeRef = useRef<(() => void) | null>(null);
  const commitTailoringMode = useCallback((mode: TailoringMode) => {
    setTailoringMode(mode);
    void saveTailoringMode(mode);
    setShowTailoringModal(false);
    if (pendingAnalyzeAfterModeRef.current) {
      pendingAnalyzeAfterModeRef.current = false;
      setTimeout(() => handleAnalyzeRef.current?.(), 0);
    }
  }, []);
  const lastSaveArgsRef = useRef<Parameters<typeof saveTailorMatchToLibrary>[0] | null>(null);
  /**
   * Depend on the individual callbacks, NOT the `saveStatus` object.
   *
   * `useTailorSaveStatus` returns a fresh object literal every render, so
   * `[saveStatus]` gave this a new identity on every render — including the one
   * caused by its own `setState("saved")`. The debounced Hub-save effect below
   * lists `persistTailorMatch` in its deps and is guarded only by `scoreStale`,
   * which a save does not clear (only a re-score does). So one applied fix
   * started a permanent loop: save → re-render → new identity → effect re-runs
   * → save. The pill strobing "Saved to My Resumes" was the visible half; the
   * invisible half was writing to the library on a timer forever.
   *
   * The three callbacks are `useCallback`s over a `[]`-dep helper, so they are
   * genuinely stable and the effect now settles. Pinned in tailorSaveStatus.test.
   */
  const { beginSave, saveSucceeded, saveFailed } = saveStatus;
  const persistTailorMatch = useCallback(async (args: Parameters<typeof saveTailorMatchToLibrary>[0]) => {
    lastSaveArgsRef.current = args;
    beginSave();
    try {
      await saveTailorMatchToLibrary(args);
      saveSucceeded();
    } catch (e) {
      console.warn("saveTailorMatchToLibrary failed", e);
      saveFailed();
    }
  }, [beginSave, saveSucceeded, saveFailed]);
  const retryTailorSave = useCallback(() => {
    if (lastSaveArgsRef.current) void persistTailorMatch(lastSaveArgsRef.current);
  }, [persistTailorMatch]);
  const [error,      setError]      = useState<string | null>(null);
  const [preview,    setPreview]    = useState(() => builderSession0?.result?.latexPreview ?? "");
  const [jdKeywords, setJdKeywords] = useState<string[]>([]);
  const [searchQueries, setSearchQueries] = useState<string[]>([]);
  const [searchSources, setSearchSources] = useState<{ title: string | null; url: string }[]>([]);
  /** Grounding from POST /api/suggest-changes-stream (research event, then coach SSE). */
  const [suggestResearchQueries, setSuggestResearchQueries] = useState<string[]>(
    () => builderSession0?.suggestResearchQueries ?? [],
  );
  const [suggestResearchSources, setSuggestResearchSources] = useState<{ title: string | null; url: string }[]>(
    () => builderSession0?.suggestResearchSources ?? [],
  );
  /** Same digest the server injected before suggestions — sent back on generate-stream to skip a second web search. */
  const [suggestResearchDigest, setSuggestResearchDigest] = useState(
    () => builderSession0?.suggestResearchDigest ?? "",
  );
  const hasSuggestResearch = suggestResearchQueries.length > 0 || suggestResearchSources.length > 0;
  const reusingSuggestWebForPdf = suggestResearchDigest.trim().length > 0;
  const [storageFailures, setStorageFailures] = useState<{ artifact: "pdf" | "tex"; reason: string }[]>([]);
  /** Right-panel "Save to library" re-upsert (compile already upserts; this is explicit retry). */
  const [libraryReSaveBusy, setLibraryReSaveBusy] = useState(false);
  const [libraryToast, setLibraryToast] = useState<string | null>(null);
  /** Toast for template customize flow (Save / Download with fresh compile). */
  const [customizeExportToast, setCustomizeExportToast] = useState<string | null>(null);
  /** Generic feedback toast (for API policy responses like scan limits). */
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);
  /** Feedback after /api/apply-suggestions completes. */
  const [applyFeedback, setApplyFeedback] = useState<{
    patchesApplied: number;
    patchesFailed: number;
    rescoring: boolean;
  } | null>(null);
  const [applyBusy, setApplyBusy] = useState(false);
  /** Incremented each time apply-suggestions succeeds — forces PDF viewer remount even if URL is unchanged. */
  const [applySeq, setApplySeq] = useState(0);
  /** Active tab in the results-phase DetailedRatingsView — lifted so clicking a resume line can switch tabs. */
  const [resultsActiveTab, setResultsActiveTab] = useState<import("@/components/DetailedRatingsView").Tab>("overall");
  /** Fast pre-analysis via /api/analyze — shows scoring before PDF compile. */
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  /** Index-based preview overrides (same model as Analyze). */
  const [tailorBulletAnalysis, setTailorBulletAnalysis] = useState<LiveBulletItem[]>([]);
  const [tailorLineOverrides, setTailorLineOverrides] = useState<Record<number, string>>({});
  const [tailorAppliedBulletIndices, setTailorAppliedBulletIndices] = useState<ReadonlySet<number>>(() => new Set());
  /** Durable original→applied text pairs so insert pills survive after overrides bake into structured. */
  const [appliedPillPairs, setAppliedPillPairs] = useState<Array<{ original: string; applied: string }>>([]);
  // Inline preview edits (Analyze parity). PATH-keyed (`exp.0.bullets.2`) for
  // neutral bullets + generic fields; ORTHOGONAL to the index-keyed
  // tailorLineOverrides used by gap-fix, so the two never collide. Path-based
  // bullet edits are baked into the structured doc at every rescore send site
  // (via applyFieldOverridesToStructured) so they actually move the score.
  const [tailorFieldOverrides, setTailorFieldOverrides] = useState<Record<string, string>>({});
  const setTailorFieldOverride = useCallback((path: string, text: string) => {
    setTailorFieldOverrides((prev) => {
      if (!text || text.trim() === "") {
        if (prev[path] === undefined) return prev;
        const { [path]: _omit, ...rest } = prev;
        return rest;
      }
      return { ...prev, [path]: text };
    });
    setScoreStale(true);
  }, []);
  // The résumé's self-authored headline (e.g. "Software Engineer"). Experience
  // job titles are a separate override (`exp.N.role` / `exp.N.head`): the user
  // can change those from the title note or the Job Title tab, and aggressive
  // mode can retitle an existing role toward the posting. Empty string = no
  // headline override, use the extracted headline as-is.
  const [tailorHeadlineOverride, setTailorHeadlineOverride] = useState("");
  const handleHeadlineOverrideChange = useCallback((text: string) => {
    setTailorHeadlineOverride(text);
    setScoreStale(true);
  }, []);
  // Popup rewrite drafts for ANALYZED bullets (index >= 0). Applying writes into
  // tailorLineOverrides so the change flows through the existing
  // synthesize/patch → rescore index pipeline (no new desync surface).
  const [tailorRewriteEdits, setTailorRewriteEdits] = useState<Record<number, string>>({});
  const patchTailorBulletRewrite = useCallback((index: number, value: string | null) => {
    setTailorRewriteEdits((prev) => {
      if (value === null) { const { [index]: _o, ...rest } = prev; return rest; }
      return { ...prev, [index]: value };
    });
  }, []);
  const patchTailorPreviewLine = useCallback((index: number, value: string | null) => {
    setTailorLineOverrides((prev) => {
      if (value === null) { const { [index]: _o, ...rest } = prev; return rest; }
      return { ...prev, [index]: value };
    });
    setScoreStale(true);
  }, []);

  useEffect(() => {
    if (!feedbackToast) return;
    const t = window.setTimeout(() => setFeedbackToast(null), 5200);
    return () => window.clearTimeout(t);
  }, [feedbackToast]);
  const hasWebResearch = searchQueries.length > 0 || searchSources.length > 0;
  /** After Template gallery / content picker / manual form — compile PDF from layout + extract only (no JD UI). */
  const [studioHandoff, setStudioHandoff] = useState(() => builderSession0?.studioHandoff ?? false);

  // ── Suggestions state (via useSuggestionsStore) ────────────────────────────
  const suggestions        = useSuggestionsStore((s) => s.suggestions);
  const suggestSummary     = useSuggestionsStore((s) => s.summary);
  const strategicTips      = useSuggestionsStore((s) => s.strategicTips);
  const interviewQuestions = useSuggestionsStore((s) => s.interviewQuestions);
  const suggestLoading     = useSuggestionsStore((s) => s.loading);
  const suggestCoachStreamText = useSuggestionsStore((s) => s.streamText);
  const suggestError       = useSuggestionsStore((s) => s.error);
  const suggestLoaderStepsDone = useSuggestionsStore((s) => s.stepsDone);
  const acceptedIds        = useSuggestionsStore((s) => s.acceptedIds);
  const rejectedIds        = useSuggestionsStore((s) => s.rejectedIds);
  const selectedSuggestionId = useSuggestionsStore((s) => s.selectedId);
  const hydrateSuggestions = useSuggestionsStore((s) => s.hydrate);
  const appendSuggestStream = useSuggestionsStore((s) => s.appendStream);
  const setSuggestLoading = useSuggestionsStore((s) => s.setLoading);
  const setSuggestError = useSuggestionsStore((s) => s.setError);
  const acceptSuggestion = useSuggestionsStore((s) => s.accept);
  const rejectSuggestion = useSuggestionsStore((s) => s.reject);
  const undoAcceptSuggestion = useSuggestionsStore((s) => s.undoAccept);
  const undoRejectSuggestion = useSuggestionsStore((s) => s.undoReject);
  const selectSuggestion = useSuggestionsStore((s) => s.select);
  const resetSuggestions = useSuggestionsStore((s) => s.reset);
  /** Clear coach suggestions without re-applying the current list (reset + hydrate was re-opening review). */
  const clearSuggestionsState = useCallback(() => {
    selectSuggestion(null);
    resetSuggestions();
    setSuggestError(null);
    setSuggestResearchDigest("");
    setSuggestResearchQueries([]);
    setSuggestResearchSources([]);
  }, [resetSuggestions, selectSuggestion, setSuggestError]);
  // Module-level, like the store's in-flight lists: a request started before
  // the user left for another nav item stays cancellable (close tab, start
  // over, a re-run) by the page they come back to.
  const jobAbortRef = useRef<Map<string, TailorAbortSlot>>(TAILOR_JOB_ABORTS);
  const resetActiveTailorWork = useCallback(() => {
    const id = useTailorWorkspaceStore.getState().activeId;
    abortTailorJob(jobAbortRef.current, id);
    useTailorWorkspaceStore.getState().clearInflight(id);
    setSuggestLoading(false);
    setGenerating(false);
    setAnalyzing(false);
    setTailorRescoring(false);
    setStatusMsg("");
  }, [setSuggestLoading]);
  // Declared above the reset callbacks that clear them. Both were introduced
  // lower down with the sequential-gap work, which put every use in
  // tryAnotherJob / startOverTailor / handleFixGap / fixEverything ahead of the
  // declaration. React Compiler then could not treat setGapFixError as a stable
  // setter, inferred it as a real dependency of the two big useCallbacks, and
  // skipped optimizing the component entirely.
  const [gapFixError, setGapFixError] = useState<string | null>(null);
  const [fixCollisionNotice, setFixCollisionNotice] = useState<{
    count: number;
    bulletExcerpt: string;
  } | null>(null);

  /** The résumé as the person wrote it, shared by every open job. The page's
   *  `candidateProfile` / `structuredUpload` show the active job's copy, which
   *  is this base until that job tailors it (see `lib/tailorJobTarget.ts`). */
  const [baseResume, setBaseResume] = useState<TailorResumeDoc>(() => ({
    candidateProfile: builderSession0?.candidateProfile ?? null,
    structuredUpload: builderSession0?.structuredUpload ?? null,
  }));
  /** A different résumé: every job's tailored copy belonged to the old one. */
  const adoptBaseResume = useCallback((doc: TailorResumeDoc) => {
    setBaseResume(doc);
    setCandidateProfile(doc.candidateProfile);
    setStructuredUpload(doc.structuredUpload);
    useTailorWorkspaceStore.getState().mapTailoredResumes(() => null);
  }, []);

  /** Clear the loaded résumé and result while preserving the current job.
   *  This lets a user compare another résumé against the same JD without
   *  re-pasting company, role, and job description. */
  const startOverTailor = useCallback(() => {
    resetActiveTailorWork();
    clearTailorJobResult(useTailorWorkspaceStore.getState().activeId);
    clearSuggestionsState();
    setError(null);
    setGapFixError(null);
    setFixCollisionNotice(null);
    setResult(null);
    setPreview("");
    setAtsResult(null);
    setAtsError(null);
    setTailorSidebarVisible(true);
    setMatchSidebarCollapsed(false);
    saveStatus.resetForNewRun();
    if (sourcePdfBlobUrlRef.current) {
      URL.revokeObjectURL(sourcePdfBlobUrlRef.current);
      sourcePdfBlobUrlRef.current = null;
    }
    setSourcePdfBlobUrl(null);
    setUploadedPdfDataUrl(null);
    adoptBaseResume(NO_RESUME);
    setUploadedFileName(null);
    lastResumeExtractRef.current = "";
    setProfileSyncUpsell(null);
  }, [clearSuggestionsState, resetActiveTailorWork, saveStatus, adoptBaseResume]);

  // No abort on unmount. Leaving for another nav item mid-scan used to cancel
  // the scan, so coming back showed the intake form and the work was lost.
  // Every request writes its outcome to the job in the store by id, and the
  // switcher shows it on the page that is mounted when it lands.

  const builderMainScrollRef = useRef<HTMLElement | null>(null);
  /** The sticky results header + the results workspace, so the pinned preview
   *  can sit exactly below the header instead of under a hardcoded offset —
   *  the header's height moves with viewport width and save-state chips. */
  const resultsHeaderRef = useRef<HTMLElement | null>(null);
  const resultsWorkspaceRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const header = resultsHeaderRef.current;
    const workspace = resultsWorkspaceRef.current;
    if (!header || !workspace) return;
    const set = () =>
      workspace.style.setProperty("--rb-results-header-h", `${header.offsetHeight}px`);
    set();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(set);
    ro.observe(header);
    return () => ro.disconnect();
    // The refs only attach once the results view mounts.
  }, [result, queueUi]);
  const scrollBuilderToTop = useCallback((behavior: ScrollBehavior = "auto") => {
    builderMainScrollRef.current?.scrollTo({ top: 0, behavior });
    if (typeof document !== "undefined") {
      document.getElementById("resume-builder-main")?.scrollTo({ top: 0, behavior });
    }
  }, []);
  /** Avoid re-running Analyze/Template session prefill + router.replace on every searchParams tick. */
  const builderPrefillAppliedRef = useRef(false);
  /** When JD text matches ``jd``, a second coach call can POST ``reuse_research_*`` to skip another web search. */
  const suggestResearchReuseGateRef = useRef<{
    jd: string;
    digest: string;
    queries: string[];
    sources: { title: string | null; url: string }[];
  } | null>(null);
  const [suggestLoaderTipIdx, setSuggestLoaderTipIdx] = useState(0);
  const [generateLoaderTipIdx, setGenerateLoaderTipIdx] = useState(0);
  const [generateLoaderStepsDone, setGenerateLoaderStepsDone] = useState(0);
  const [uploadLoaderStep, setUploadLoaderStep] = useState(0);
  /** Linked selection: click a highlighted résumé line → scroll/highlight matching suggestion card (Analyze-style). */

  /** Template handoff — post-compile UI: HTML live paper (instant Style tab) + exported PDF; Save / Download run a fresh compile. */
  const [customizeTab, setCustomizeTab] = useState<"style" | "sections" | "add">("style");
  const [previewAccentHex, setPreviewAccentHex] = useState("#1d4ed8");
  const [previewFontSize, setPreviewFontSize] = useState<"small" | "standard" | "large">("standard");
  const [previewSpacing, setPreviewSpacing] = useState<"compact" | "balanced" | "spacious">("balanced");

  // Gap-fix micro-suggestion panel state (Phase 1)
  const [gapFixLoading, setGapFixLoading] = useState<string | null>(null); // gap name being fetched
  type GapFixSuggestion = {
    /** "summary" when the change is a sentence for the summary. */
    target?: string;
    added?: string;
    id: string; section: string; original: string; suggested: string; reason: string; priority: string;
    employer?: string;
    /** Server-flagged tech the résumé does not otherwise evidence. */
    unverified_terms?: string[];
    /** Same, for a figure with no source in the résumé. */
    unverified_numerals?: string[];
    suggested_role?: string;
    original_role?: string;
  };
  const [gapFixPanel, setGapFixPanel] = useState<{
    gapName: string;
    gapNotes: string;
    suggestions: GapFixSuggestion[];
    gapType: AddressedGapAction["type"];
    atsFallback?: boolean;
    targetTerms?: string[];
  } | null>(null);
  /** True while a gap-fix suggestion is being applied + PDF compiled + rescored. */
  const [gapApplyBusy, setGapApplyBusy] = useState(false);

  // Phase 3 — Gap status tracking: which gap names have been addressed
  const [addressedGaps, setAddressedGaps] = useState<Set<string>>(new Set());
  const [addressedGapActions, setAddressedGapActions] = useState<AddressedGapAction[]>([]);
  const [gapFixDrafts, setGapFixDrafts] = useState<Record<string, string>>({});
  const [tailorRescoring, setTailorRescoring] = useState(false);
  /** True after a gap fix is applied locally — the displayed match score is now
   *  optimistic and a real /api/analyze re-check is available on demand. */
  const [scoreStale, setScoreStale] = useState(false);
  /** Lets handleFixGap auto-apply without reordering the large applyGapFixes callback. */
  const applyGapFixesRef = useRef<
    (
      items: Array<{
        id: string; section: string; original: string; suggested: string;
        reason: string; priority: string; employer?: string;
        suggested_role?: string; original_role?: string;
      }>,
      gapNameOverride?: string,
      opts?: { closePanel?: boolean; gapType?: AddressedGapAction["type"]; allowRetitle?: boolean },
    ) => Promise<void>
  >(async () => {});

  useEffect(() => {
    if (!gapFixPanel?.gapName) {
      setGapFixDrafts({});
      return;
    }
    const next: Record<string, string> = {};
    for (const s of gapFixPanel.suggestions) {
      next[s.id] = s.suggested;
    }
    setGapFixDrafts(next);
  }, [gapFixPanel?.gapName, gapFixPanel?.suggestions]);

  // Phase 2 — Inline bullet editor state
  const [bulletEditorOpen, setBulletEditorOpen] = useState(false);
  const [bulletEdits, setBulletEdits] = useState<Map<number, string>>(new Map());
  /** requirementConcepts from the analyze response. Kept so the scoreboard can
   *  hand them back to /api/tailor/score-preview and recount coverage without
   *  another extraction: that round-trip is what makes the "live" label true. */
  const [requirementConcepts, setRequirementConcepts] = useState<readonly unknown[]>([]);

  const readTailorJobFields = (): TailorJobFields => ({
    company,
    role,
    jd,
    jobUrl,
    result,
    preview,
    jdKeywords,
    analyzeError,
    error,
    requirementConcepts,
    tailorBulletAnalysis,
    tailorLineOverrides,
    tailorAppliedBulletIndices: [...tailorAppliedBulletIndices],
    appliedPillPairs,
    tailorFieldOverrides,
    tailorHeadlineOverride,
    tailorRewriteEdits,
    addressedGaps: [...addressedGaps],
    addressedGapActions,
    scoreStale,
    suggestResearchDigest,
    suggestResearchQueries,
    suggestResearchSources,
    resultsActiveTab,
    bulletEdits: [...bulletEdits.entries()],
    tailoredResume: tailorResumeLayer({ candidateProfile, structuredUpload }, baseResume),
  });

  const applyTailorJob = (job: TailorJobTarget) => {
    const work = job.work;
    setCompany(work.company);
    setRole(work.role);
    setJd(work.jd);
    setJobUrl(work.jobUrl);
    setResult(work.result);
    setPreview(work.preview);
    setJdKeywords(work.jdKeywords);
    setAnalyzeError(work.analyzeError);
    setError(work.error);
    setRequirementConcepts(work.requirementConcepts);
    setTailorBulletAnalysis(work.tailorBulletAnalysis);
    setTailorLineOverrides(work.tailorLineOverrides);
    setTailorAppliedBulletIndices(new Set(work.tailorAppliedBulletIndices));
    setAppliedPillPairs(work.appliedPillPairs);
    setTailorFieldOverrides(work.tailorFieldOverrides);
    setTailorHeadlineOverride(work.tailorHeadlineOverride);
    setTailorRewriteEdits(work.tailorRewriteEdits);
    setAddressedGaps(new Set(work.addressedGaps));
    setAddressedGapActions(work.addressedGapActions);
    setScoreStale(work.scoreStale);
    setSuggestResearchDigest(work.suggestResearchDigest);
    setSuggestResearchQueries(work.suggestResearchQueries);
    setSuggestResearchSources(work.suggestResearchSources);
    setResultsActiveTab(work.resultsActiveTab as import("@/components/DetailedRatingsView").Tab);
    setBulletEdits(new Map(work.bulletEdits));
    const resume = tailorResumeForJob(work, baseResume);
    setCandidateProfile(resume.candidateProfile);
    setStructuredUpload(resume.structuredUpload);
    setGapFixPanel(null);
    setFixCollisionNotice(null);
    setGapFixError(null);
  };

  const {
    ready: tailorJobsReady,
    atCap: tailorJobsAtCap,
    bootTailorJobs,
    focusJob,
    openBlankJob,
    closeJob,
    openPastedJob,
  } = useTailorJobSwitcher({
    getWork: readTailorJobFields,
    apply: applyTailorJob,
    onLeave: () => {
      const { activeId, inflight } = useTailorWorkspaceStore.getState();
      setAnalyzing(inflight.scan.includes(activeId));
      setSuggestLoading(inflight.suggest.includes(activeId));
      setGenerating(inflight.generate.includes(activeId));
      setTailorRescoring(inflight.rescore.includes(activeId));
    },
    onDismiss: (id) => {
      abortTailorJob(jobAbortRef.current, id);
    },
  });
  const activeTailorFolder = useTailorWorkspaceStore(
    (s) => s.targets.find((job) => job.id === s.activeId)?.savedFolder ?? null,
  );

  const [candidateProfile,    setCandidateProfile]    = useState<string | null>(
    () => builderSession0?.candidateProfile ?? null,
  );
  const [resumeHeaderLines, setResumeHeaderLines] = useState<string[]>([]);
  /** Default collapsed once results exist so the preview owns the width. */
  const [matchSidebarCollapsed, setMatchSidebarCollapsed] = useState(true);
  // History is useful, but it should not take a third of the intake screen
  // before the user asks for it. Keep it one click away.
  const [tailorSidebarVisible, setTailorSidebarVisible] = useState(false);
  const [uploadedFileName,    setUploadedFileName]    = useState<string | null>(
    () => builderSession0?.uploadedFileName ?? null,
  );
  const { upload: uploadResume, loading: uploadingPdf, error: uploadError, clearError: clearUploadError } = useUploadResume();
  const [uploadTypeError, setUploadTypeError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  /** Latest PDF extract text — used to merge into saved Profile */
  const lastResumeExtractRef = useRef<string>("");
  /** Structured resume from upload / generate-stream — drives Tailor WYSIWYG preview (not text parse). */
  const [structuredUpload, setStructuredUpload] = useState<{
    profile: string;
    structured: StructuredResume;
  } | null>(() => builderSession0?.structuredUpload ?? null);

  const openHistoryJob = (record: {
    folder: string;
    company: string;
    role: string;
    job_description?: string | null;
    score: number | null;
    resume_doc?: Record<string, unknown> | null;
  }) => {
    const doc = record.resume_doc;
    const profile = typeof doc?.profile === "string" ? doc.profile : "";
    if (!candidateProfile && profile.trim()) {
      setUploadedFileName("From library");
      const structured = doc?.structured ?? doc?.structuredResume;
      let structuredUploadNext: TailorResumeDoc["structuredUpload"] = baseResume.structuredUpload;
      if (structured && typeof structured === "object") {
        const parsed = normalizeStructuredResume(structured as StructuredResume);
        if (parsed && isStructuredUsable(parsed)) {
          structuredUploadNext = { profile, structured: parsed };
        }
      }
      adoptBaseResume({ candidateProfile: profile, structuredUpload: structuredUploadNext });
    }
    if (!openPastedJob({
      company: record.company,
      role: record.role,
      jd: record.job_description ?? "",
      savedFolder: record.folder,
      score: record.score,
    })) {
      setTailorSidebarVisible(true);
    }
  };

  /** Bullet-level structural op (drag-reorder / add / delete) from the Tailor
   *  preview. Mutates the uploaded structured doc (the authoritative scored
   *  input on rescore) and remaps path-keyed field overrides to follow.
   *  Also syncs candidateProfile text so Hub/rescore see the same bullets. */
  const applyTailorBulletOp = useCallback((op: StructuredBulletOp) => {
    let nextProfile: string | null = null;
    setStructuredUpload((prev) => {
      if (!prev) return prev;
      const next = applyBulletOpToStructured(prev.structured, op);
      if (!next) return prev;
      nextProfile = structuredToPlainText(next) || prev.profile;
      return { profile: nextProfile, structured: next };
    });
    if (nextProfile !== null) {
      setCandidateProfile(nextProfile);
    }
    setTailorFieldOverrides((prev) => remapOverlayPaths(prev, op.pathRemap));
    setScoreStale(true);
  }, [setStructuredUpload, setCandidateProfile, setTailorFieldOverrides, setScoreStale]);
  /** Add a credential to the résumé's Education section.
   *
   *  Mirrors applyTailorBulletOp: write the structured doc, re-flatten it into
   *  candidateProfile so the Hub and the rescore read the same document the
   *  preview shows, and mark the score stale. Going through structuredUpload
   *  is what makes the entry reach the preview, the download and the rescore
   *  at once -- appending to the flat text alone would show in none of them. */
  //
  // Shared, not per job: a degree is a fact about the person, it carries no
  // gap receipt to undo, and every posting should see it. So it goes into the
  // base and into each job's own copy.
  const handleAddEducation = useCallback((entry: StructuredResumeEducation) => {
    const live = { candidateProfile, structuredUpload };
    if (!live.structuredUpload) return;
    const nextBase = withEducation(baseResume, entry);
    const nextLive = tailorResumeLayer(live, baseResume) === null ? nextBase : withEducation(live, entry);
    setBaseResume(nextBase);
    setCandidateProfile(nextLive.candidateProfile);
    setStructuredUpload(nextLive.structuredUpload);
    useTailorWorkspaceStore.getState().mapTailoredResumes((doc) => withEducation(doc, entry));
    setScoreStale(true);
  }, [candidateProfile, structuredUpload, baseResume, setScoreStale]);

  /** What the last fix did to the Skills section, or the offer to create one. */
  const [skillsFollowUp, setSkillsFollowUp] = useState<SkillsFollowUp | null>(null);

  /** Add a missing keyword to the résumé's Skills section.
   *
   *  Founder-asked 2026-08-15: a bare tool keyword has a natural home in
   *  Skills — no bullet story to disturb, the scanner counts it the same, and
   *  the bullet weave stays available as the stronger option. Same structured
   *  write path as handleAddEducation, PLUS the applied-receipt bookkeeping
   *  from applyGapFixes: the row must flip to a ✓ where the user pressed the
   *  button, not vanish on the next recount (the queue's first invariant).
   *  Returns whether anything was written so the expansion can say "already
   *  listed" instead of silently pretending. */
  const handleAddSkill = useCallback((item: { name: string }): boolean => {
    let nextProfile: string | null = null;
    let added = false;
    let categoryUsed = "Tools";
    setStructuredUpload((prev) => {
      if (!prev) return prev;
      categoryUsed = guessSkillCategory(item.name, prev.structured);
      const res = addSkillsToStructured(prev.structured, [item.name], categoryUsed);
      if (res.added.length === 0) return prev;
      added = true;
      nextProfile = structuredToPlainText(res.structured) || prev.profile;
      return { profile: nextProfile, structured: res.structured };
    });
    if (!added) return false;
    if (nextProfile !== null) setCandidateProfile(nextProfile);
    setSkillsFollowUp((prev) => mergeSkillsFollowUp(prev, { kind: "added", groups: [{ category: categoryUsed, tools: [item.name] }] }));
    setAddressedGaps((prev) => new Set([...prev, item.name]));
    setAddressedGapActions((prev) => {
      const id = makeStableGapId(item.name, "keyword");
      if (prev.some((a) => a.id === id)) return prev;
      // appliedText = the term itself, so the receipt's "See it" scroll can
      // find the word where it now lives (the Skills line); via marks it for
      // the change log, which renders and undoes a skills add differently
      // from a bullet rewrite.
      return [...prev, { id, label: item.name, type: "keyword", appliedText: item.name, via: "skills" }];
    });
    setScoreStale(true);
    return true;
  }, [setStructuredUpload, setCandidateProfile, setAddressedGaps, setAddressedGapActions, setScoreStale]);

  /**
   * File the tools a fix brought in under the Skills group each belongs to.
   *
   * A bullet that names a tool the Skills section does not list is half an
   * edit: the scanner's skills sweep misses it and a recruiter reads the two
   * sections as disagreeing. So any tool an applied fix introduces, whether
   * the writer named it, the user vouched for it, or the user typed it, is
   * added to Skills too. With no Skills section the page does not invent one
   * silently; it offers, and `createSkillsSectionWith` does the write.
   */
  // Read through a ref: the bulk pass calls this at the end of a loop that
  // has been awaiting for a while, and the closure's copy is stale by then.
  const structuredNowRef = useRef(structuredUpload?.structured ?? null);
  useEffect(() => { structuredNowRef.current = structuredUpload?.structured ?? null; }, [structuredUpload]);
  /** Receipts for tools filed into Skills so Undo can take them back.
   *  Distinct ids (`skill-add:…`) so they never collide with a gap the
   *  user later weaves into a bullet; undoing the skill must not un-apply
   *  that rewrite. */
  const rememberSkillAdds = useCallback((tools: readonly string[]) => {
    setAddressedGapActions((prev) => {
      const have = new Set(
        prev
          .filter((a) => a.via === "skills")
          .map((a) => (a.appliedText ?? a.label).trim().toLowerCase()),
      );
      const extra: AddressedGapAction[] = [];
      for (const raw of tools) {
        const tool = raw.trim();
        if (!tool) continue;
        const key = tool.toLowerCase();
        if (have.has(key)) continue;
        have.add(key);
        extra.push({
          id: `skill-add:${key}`,
          label: tool,
          type: "keyword",
          appliedText: tool,
          via: "skills",
        });
      }
      return extra.length ? [...prev, ...extra] : prev;
    });
  }, [setAddressedGapActions]);

  const fileToolsInSkills = useCallback((tools: readonly string[]) => {
    const structured = structuredNowRef.current;
    const pending = toolsNotListed(tools, structured);
    if (!structured || pending.length === 0) return;
    if (!hasSkillsSection(structured)) {
      setSkillsFollowUp((prev) => mergeSkillsFollowUp(prev, { kind: "offer", tools: pending }));
      return;
    }
    const groups = groupToolsByCategory(pending, structured);
    let nextProfile: string | null = null;
    setStructuredUpload((prev) => {
      if (!prev) return prev;
      let doc = prev.structured;
      for (const g of groups) doc = addSkillsToStructured(doc, g.tools, g.category).structured;
      if (doc === prev.structured) return prev;
      nextProfile = structuredToPlainText(doc) || prev.profile;
      return { profile: nextProfile, structured: doc };
    });
    if (nextProfile === null) return;
    setCandidateProfile(nextProfile);
    rememberSkillAdds(pending);
    setSkillsFollowUp((prev) => mergeSkillsFollowUp(prev, { kind: "added", groups }));
    setScoreStale(true);
  }, [setStructuredUpload, setCandidateProfile, setScoreStale, rememberSkillAdds]);

  const createSkillsSectionWith = useCallback((tools: string[]) => {
    const groups = groupToolsByCategory(tools, null);
    let nextProfile: string | null = null;
    setStructuredUpload((prev) => {
      if (!prev) return prev;
      let doc = prev.structured;
      for (const g of groups) doc = addSkillsToStructured(doc, g.tools, g.category).structured;
      nextProfile = structuredToPlainText(doc) || prev.profile;
      return { profile: nextProfile, structured: doc };
    });
    if (nextProfile === null) return;
    setCandidateProfile(nextProfile);
    rememberSkillAdds(tools);
    setSkillsFollowUp((prev) => mergeSkillsFollowUp(prev, { kind: "added", groups }));
    setScoreStale(true);
  }, [setStructuredUpload, setCandidateProfile, setScoreStale, rememberSkillAdds]);

  /**
   * A line the user wrote for a requirement, under the role they picked.
   *
   * Same structured write as a preview add (`applyTailorBulletOp`), so it
   * reaches the preview, the download and the rescore at once. Plus the
   * receipt: the row flips to applied with `via: "bullet"` so the change log
   * can show the line and undo it by text, and the tools they named go to
   * Skills.
   */
  const addOwnBulletForGap = useCallback(async (
    item: QueueItem,
    text: string,
    entryPath: string,
    tools: string[],
  ) => {
    const line = text.trim();
    if (!line) return;
    if (!structuredUpload?.structured) {
      throw new Error("Upload your résumé first so the line has a role to go under.");
    }
    applyTailorBulletOp({ entryPath, action: { type: "add", text: line }, pathRemap: {} });
    setAddressedGaps((prev) => new Set([...prev, item.name]));
    setAddressedGapActions((prev) => {
      const type = item.kind === "contextual" ? "keyword" : item.kind;
      const id = makeStableGapId(item.name, type);
      const rest = prev.filter((a) => a.id !== id);
      return [...rest, { id, label: item.name, type, appliedText: line, via: "bullet", entryPath }];
    });
    setResult((prev) => {
      if (!prev?.ratings) return prev;
      const type = item.kind === "contextual" ? "keyword" : item.kind;
      return { ...prev, ratings: applyOptimisticGapAddressed(prev.ratings, item.name, type) };
    });
    fileToolsInSkills(collectAppliedTools({ applied: line, vouched: tools }));
  }, [structuredUpload, applyTailorBulletOp, setAddressedGaps, setAddressedGapActions, setResult, fileToolsInSkills]);

  /** Object URL for the last uploaded PDF — powers true PDF highlights in suggestions (revoked on replace / unmount). */
  const sourcePdfBlobUrlRef = useRef<string | null>(null);
  const [uploadedPdfDataUrl, setUploadedPdfDataUrl] = useState<string | null>(
    () => builderSession0?.uploadedPdfDataUrl ?? null,
  );
  /** Displayed PDF URL: prefer fresh blob URL from current session, fall back to persisted data URL. */
  const [sourcePdfBlobUrl, setSourcePdfBlobUrl] = useState<string | null>(
    () => builderSession0?.uploadedPdfDataUrl ?? null,
  );
  const [profileSyncUpsell, setProfileSyncUpsell] = useState<{
    autoFilled: boolean;
    filledLabels: string[];
    hintedCount: number;
  } | null>(null);
  const [profileAutofillUpload, setProfileAutofillUpload] = useState(false);
  const profileAutofillCheckboxId = useId();

  const [extractingJd, setExtractingJd] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);

  const acceptedDepsKey = [...acceptedIds].sort().join("\0");
  const rejectedDepsKey = [...rejectedIds].sort().join("\0");
  const suggestionPdfDocKey = useMemo(
    () => `${sourcePdfBlobUrl ?? ""}\u001e${acceptedDepsKey}\u001e${rejectedDepsKey}`,
    [sourcePdfBlobUrl, acceptedDepsKey, rejectedDepsKey],
  );

  useEffect(() => {
    lastResumeExtractRef.current = (candidateProfile ?? "").trim();
  }, [candidateProfile]);

  useEffect(() => () => {
    if (sourcePdfBlobUrlRef.current) {
      URL.revokeObjectURL(sourcePdfBlobUrlRef.current);
      sourcePdfBlobUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    saveBuilderSessionToDraft({
      v: 1,
      // The shared résumé, not the open job's copy: each job's copy is saved
      // with the job (`tailorJobs[].tailoredResume`). Saving the live copy
      // here would make one job's tailoring everyone's résumé after a refresh.
      candidateProfile: baseResume.candidateProfile,
      uploadedFileName,
      uploadedPdfDataUrl,
      baseFolder,
      studioHandoff,
      suggestions,
      suggestSummary,
      strategicTips,
      interviewQuestions,
      acceptedSuggestionIds: [...acceptedIds],
      rejectedSuggestionIds: [...rejectedIds],
      result,
      suggestResearchDigest,
      suggestResearchQueries,
      suggestResearchSources,
      // Ref, not state — persisted opportunistically whenever another field
      // changes. On upload, candidateProfile changes in the same tick the ref is
      // set, so this captures it; restored into the ref on next mount.
      structuredUpload: baseResume.structuredUpload,
    });
  }, [
    baseResume,
    uploadedFileName,
    uploadedPdfDataUrl,
    baseFolder,
    studioHandoff,
    suggestions,
    suggestSummary,
    strategicTips,
    interviewQuestions,
    acceptedDepsKey,
    rejectedDepsKey,
    result,
    suggestResearchDigest,
    suggestResearchQueries,
    suggestResearchSources,
  ]);

  // Restore suggestions store from localStorage on mount (survives page refresh)
  useEffect(() => {
    const s0 = builderSession0;
    if (s0?.suggestions && s0.suggestions.length > 0) {
      hydrateSuggestions(
        s0.suggestions,
        s0.suggestSummary,
        s0.strategicTips,
        s0.interviewQuestions,
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // run once on mount only

  useEffect(() => {
    bootTailorJobs();
  }, [bootTailorJobs]);

  useEffect(() => {
    setProfileAutofillUpload(getProfileAutofillFromUpload());
  }, []);

  useEffect(() => {
    if (!suggestLoading) {
      setSuggestLoaderTipIdx(0);
      return;
    }
    const phaseTicker = setInterval(() => {
      useSuggestionsStore.getState().incrementStep();
    }, 2800);
    const tipTicker = setInterval(() => {
      setSuggestLoaderTipIdx((i) => (i + 1) % SUGGEST_LOADER_TIPS.length);
    }, 2600);
    return () => {
      clearInterval(phaseTicker);
      clearInterval(tipTicker);
    };
  }, [suggestLoading]);

  useEffect(() => {
    if (!generating) {
      setGenerateLoaderTipIdx(0);
      setGenerateLoaderStepsDone(0);
      return;
    }
    const phaseTicker = setInterval(() => {
      setGenerateLoaderStepsDone((s) => Math.min(s + 1, 3));
    }, 3200);
    const tipTicker = setInterval(() => {
      setGenerateLoaderTipIdx((i) => (i + 1) % GENERATE_LOADER_TIPS.length);
    }, 2800);
    return () => {
      clearInterval(phaseTicker);
      clearInterval(tipTicker);
    };
  }, [generating]);

  useEffect(() => {
    if (!uploadingPdf) {
      setUploadLoaderStep(0);
      return;
    }
    // Tip rotation lives inside BuilderUploadExtractLoader now (useRotatingTip,
    // 5s random); only the step phases are timed here.
    const stepTicker = setInterval(() => {
      setUploadLoaderStep((s) => Math.min(s + 1, 2));
    }, 2200);
    return () => {
      clearInterval(stepTicker);
    };
  }, [uploadingPdf]);

  // Prefill from Analyze (`fromAnalyze=1`) or Template Studio (`fromTemplateStudio=1`) — run once.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(searchParams.toString());
    const intentJob = sp.get("intent") === "job";
    const fromAnalyze = sp.get("fromAnalyze") === "1";
    const fromTemplateStudio = sp.get("fromTemplateStudio") === "1";
    const flow = (sp.get("flow") || "tailor").toLowerCase();

    if (!intentJob && !fromAnalyze && !fromTemplateStudio) return;

    // intent=job must be RE-appliable: the History rail lives INSIDE this
    // component, so a pick happens while the builder is already mounted —
    // gated on the run-once ref, the click stashed its data, changed the
    // URL, and nothing ever read the stash (field: "when i click any past
    // tailor jobs it is not showing anything or doing anything"). Its real
    // guard is the stash itself, which is consumed and removed below, so
    // re-running on an empty stash is a no-op and cannot clear live state.
    // The Analyze/Template-Studio handoffs keep the one-shot ref.
    if (!intentJob && builderPrefillAppliedRef.current) return;

    builderPrefillAppliedRef.current = true;

    if (intentJob) {
      setStudioHandoff(false);
      try {
        sessionStorage.removeItem(RN_BUILDER_LAYOUT_ONLY_KEY);
        // A posting from the Chrome extension arrives in the URL fragment,
        // which never reaches a server. Take it into the same keys every
        // other handoff uses, then read them below like any other.
        consumeExtensionJobHandoff();
        const profile = sessionStorage.getItem("rn_builder_profile_prefill");
        const structRaw = sessionStorage.getItem("rn_builder_structured_prefill");
        const jdPre = sessionStorage.getItem(TAILOR_PREFILL_JD);
        const companyPre = sessionStorage.getItem(TAILOR_PREFILL_COMPANY);
        const rolePre = sessionStorage.getItem(TAILOR_PREFILL_ROLE);
        if (jdPre || companyPre || rolePre) {
          openPastedJob({
            company: companyPre ?? undefined,
            role: rolePre ?? undefined,
            jd: jdPre ?? undefined,
          });
        }
        if (profile) {
          setUploadedFileName("From library");
          let structuredUploadNext: TailorResumeDoc["structuredUpload"] = baseResume.structuredUpload;
          if (structRaw) {
            try {
              const parsed = normalizeStructuredResume(JSON.parse(structRaw) as StructuredResume);
              if (parsed && isStructuredUsable(parsed)) {
                structuredUploadNext = { profile, structured: parsed };
              }
            } catch { /* ignore */ }
          }
          adoptBaseResume({ candidateProfile: profile, structuredUpload: structuredUploadNext });
        }
        sessionStorage.removeItem(TAILOR_PREFILL_JD);
        sessionStorage.removeItem(TAILOR_PREFILL_COMPANY);
        sessionStorage.removeItem(TAILOR_PREFILL_ROLE);
      } catch { /* ignore */ }
      router.replace(resolveIntentJobRedirect(pathname, sp));
      return;
    }

    try {
      const profile = sessionStorage.getItem("rn_builder_profile_prefill");
      const jdPre = sessionStorage.getItem(TAILOR_PREFILL_JD);
      const companyPre = sessionStorage.getItem(TAILOR_PREFILL_COMPANY);
      const rolePre = sessionStorage.getItem(TAILOR_PREFILL_ROLE);
      if ((fromAnalyze || fromTemplateStudio) && profile) {
        setUploadedFileName(fromTemplateStudio ? "From template studio" : "From Analyze");
        clearTailorJobResult(useTailorWorkspaceStore.getState().activeId);
        setResult(null);
        setPreview("");
        let structuredUploadNext: TailorResumeDoc["structuredUpload"] = baseResume.structuredUpload;
        try {
          const structRaw = sessionStorage.getItem("rn_builder_structured_prefill");
          if (structRaw) {
            const parsed = normalizeStructuredResume(JSON.parse(structRaw) as StructuredResume);
            if (parsed && isStructuredUsable(parsed)) {
              structuredUploadNext = { profile, structured: parsed };
            }
            sessionStorage.removeItem("rn_builder_structured_prefill");
          }
        } catch { /* ignore */ }
        adoptBaseResume({ candidateProfile: profile, structuredUpload: structuredUploadNext });
      }
      if (jdPre) {
        setJdRaw(jdPre);
        saveDraft({ jd: jdPre });
      }
      if (companyPre) {
        setCompanyRaw(companyPre);
        saveDraft({ company: companyPre });
      }
      if (rolePre) {
        setRoleRaw(rolePre);
        saveDraft({ role: rolePre });
      }
      if (fromAnalyze) {
        sessionStorage.removeItem("rn_builder_profile_prefill");
        sessionStorage.removeItem(RN_BUILDER_LAYOUT_ONLY_KEY);
      }
      sessionStorage.removeItem(TAILOR_PREFILL_JD);
      sessionStorage.removeItem(TAILOR_PREFILL_COMPANY);
      sessionStorage.removeItem(TAILOR_PREFILL_ROLE);
      sessionStorage.removeItem("rn_builder_from_analyze");
      if (fromTemplateStudio) sessionStorage.removeItem("rn_builder_profile_prefill");
    } catch { /* ignore */ }

    if (fromAnalyze && flow === "tailor") {
      setStudioHandoff(false);
      const baseQ = sp.get("base");
      const styleRef = sp.get("styleRef");
      let next = tailorHref();
      if (baseQ) next += `&base=${encodeURIComponent(baseQ)}`;
      if (styleRef) next += `&styleRef=${encodeURIComponent(styleRef)}`;
      router.replace(next);
    } else if (fromTemplateStudio) {
      try {
        sessionStorage.removeItem(RN_BUILDER_LAYOUT_ONLY_KEY);
      } catch { /* ignore */ }
      router.replace("/template-builder/");
    }
  }, [router, searchParams, pathname]);

  // ── ATS state — populated lazily when the user opens the ATS panel. ──
  const [atsResult,    setAtsResult]    = useState<AtsResult | null>(null);
  const [atsLoading,   setAtsLoading]   = useState(false);
  const [atsError,     setAtsError]     = useState<string | null>(null);
  // OAuth busy state now lives in the shared sign-in modal; kept as a constant
  // so the ATS sign-in prompt's API is unchanged.
  const atsOAuthBusy = false;

  const importFromUrl = useCallback(async (): Promise<{ company?: string; role?: string; job_description?: string } | null> => {
    const url = jobUrl.trim();
    if (!url) { setExtractError("Paste a job posting URL first."); return null; }
    setExtractingJd(true);
    setExtractError(null);
    try {
      const resp = await apiFetch("/api/extract-jd", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const json = await parseJsonOrThrow<{ error?: string; company?: string; role?: string; job_description?: string }>(resp);
      if (!resp.ok) throw new Error(toUserFriendlyErrorMessage(json.error ?? "Couldn't extract JD from that URL."));
      if (json.company) setCompany(json.company);
      if (json.role)    setRole(json.role);
      if (json.job_description) setJd(json.job_description);
      return {
        company: json.company,
        role: json.role,
        job_description: json.job_description,
      };
    } catch (e: unknown) {
      setExtractError(e instanceof Error ? e.message : String(e));
      return null;
    } finally {
      setExtractingJd(false);
    }
  }, [jobUrl]);

  const [user, setUser] = useState<User | null>(null);
  // Refresh the stored tailoring mode whenever the signed-in user changes.
  useEffect(() => {
    let alive = true;
    void fetchTailoringMode().then((m) => { if (alive && m) setTailoringMode(m); });
    return () => { alive = false; };
  }, [user?.id]);
  /** After first getSession completes — avoids auto-ATS racing before user is known. */
  const [authReady, setAuthReady] = useState(false);
  const [styleReferenceFolder, setStyleReferenceFolderState] = useState(DEFAULT_REFERENCE_FOLDER);

  const setStyleReferenceFolder = useCallback((folder: string) => {
    const next = isValidResumeStyleFolder(folder) ? folder : DEFAULT_REFERENCE_FOLDER;
    setStyleReferenceFolderState(next);
    saveDraft({ styleReferenceFolder: next });
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let next: string | null = null;
    const q = new URLSearchParams(window.location.search).get("styleRef");
    if (q && isValidResumeStyleFolder(q)) next = q;
    if (!next) {
      try {
        const s = sessionStorage.getItem("rn_builder_style_ref");
        if (s && isValidResumeStyleFolder(s)) next = s;
      } catch { /* ignore */ }
    }
    if (!next) {
      try {
        const d = loadDraft();
        if (typeof d.styleReferenceFolder === "string" && isValidResumeStyleFolder(d.styleReferenceFolder)) {
          next = d.styleReferenceFolder;
        }
      } catch { /* ignore */ }
    }
    if (next) setStyleReferenceFolderState(next);
  }, []);

  useEffect(() => {
    const supabase = getSupabaseClient();
    let cancelled = false;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!cancelled) setUser(data.session?.user ?? null);
      })
      .finally(() => {
        if (!cancelled) setAuthReady(true);
      });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_ev, s) => setUser(s?.user ?? null));
    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  const signInForAts = useCallback(async () => {
    setAtsError(null);
    openSignIn({ ask: "tailor_match" });
  }, [openSignIn]);

  const runAtsCheck = useCallback(async (folder: string, updateMatchScore = false) => {
    if (!user?.id) {
      setAtsError("Sign in to run ATS and job match.");
      return;
    }
    setAtsLoading(true);
    setAtsError(null);
    try {
      const delay = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));
      let parsedSlim: { sections: ParsedSection[] } | undefined;
      try {
        const uid = user.id;
        const parseUrl =
          apiUrl(`/api/resume/${encodeURIComponent(folder)}`) +
          `?user_id=${encodeURIComponent(uid)}`;
        const pr = await fetch(parseUrl);
        if (pr.ok) {
          const parsed = await parseJsonOrThrow<{ sections?: ParsedSection[]; error?: string }>(pr);
          if (Array.isArray(parsed.sections) && parsed.sections.length > 0) {
            parsedSlim = { sections: parsed.sections };
          }
        }
      } catch {
        /* optional — ATS falls back to PDF line heuristics for bullets */
      }

      let lastErr: Error | null = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        const resp = await apiFetch(`/api/ats-check/${encodeURIComponent(folder)}`, {
          method:  "POST",
          headers: { "Content-Type": "application/json" },
          body:    JSON.stringify({
            jd: jd.slice(0, 8000),
            user_id: user.id,
            target_role: role.trim(),
            ...(parsedSlim ? { parsed: parsedSlim } : {}),
          }),
        });
        const json = await parseJsonOrThrow<AtsResult & { error?: string }>(resp);
        if (resp.ok) {
          const normalized = normalizeAtsResult(json);
          setAtsResult(normalized);
          // When called after applying suggestions, also update the match score in ratings
          if (updateMatchScore && normalized.score > 0) {
            setResult((prev) => {
              if (!prev?.ratings || !("overall_score" in prev.ratings)) return prev;
              return {
                ...prev,
                ratings: {
                  ...prev.ratings,
                  overall_score: normalized.score,
                  match_score: normalized.score,
                },
              };
            });
          }
          lastErr = null;
          break;
        }
        const msg = toUserFriendlyErrorMessage(json.error ?? "ATS check failed.");
        lastErr = new Error(msg);
        const retryableNotFound =
          resp.status === 404 && /not found locally or in storage/i.test(msg);
        if (!retryableNotFound || attempt === 1) break;
        await delay(1400);
      }
      if (lastErr) throw lastErr;
    } catch (e: unknown) {
      setAtsError(e instanceof Error ? e.message : String(e));
    } finally {
      setAtsLoading(false);
    }
  }, [jd, user, role]);

  const atsAutoRanForRef = useRef<string | null>(null);

  // Drop ATS when signed out (API requires a real user id).
  useEffect(() => {
    if (!authReady) return;
    if (!user?.id) {
      atsAutoRanForRef.current = null;
      setAtsResult(null);
      setAtsError(null);
    }
  }, [authReady, user?.id]);

  // Reset ATS when a new résumé folder is generated
  useEffect(() => {
    atsAutoRanForRef.current = null;
    setAtsResult(null);
    setAtsError(null);
  }, [result?.folder]);

  // Auto-run ATS once per folder + PDF (signed-in users only). Skip for template/layout handoff.
  useEffect(() => {
    if (studioHandoff) return;
    if (!authReady || !user?.id || !result?.folder || !result?.pdfUrl || atsLoading) return;
    const runKey = `${result.folder}|${result.pdfUrl}`;
    if (atsAutoRanForRef.current === runKey) return;
    atsAutoRanForRef.current = runKey;
    void runAtsCheck(result.folder);
  }, [authReady, user?.id, result?.folder, result?.pdfUrl, atsLoading, studioHandoff, runAtsCheck]);

  const tailorStructuredResume = useMemo<StructuredResume | null>(() => {
    const normalized = normalizeStructuredResume(structuredUpload?.structured ?? null);
    if (!isStructuredUsable(normalized)) return null;
    // Prefer flat text over a shell structured extract (header + edu/project
    // names, empty EXPERIENCE) — Match score already uses the full profile.
    const flat =
      (structuredUpload?.profile || "").trim()
      || (candidateProfile || "").trim();
    if (isStructuredTooSparseForFlatText(normalized, flat)) return null;
    return normalized;
  }, [structuredUpload, candidateProfile]);

  /**
   * Retitle an existing Experience row. Writes path overrides so the preview,
   * PDF clone, and rescore all see the new role. `requireDefensible` is for
   * the aggressive/model path; the user typing a title is theirs to vouch for.
   */
  const applyExperienceTitleChange = useCallback((
    index: number,
    newRole: string,
    opts?: { requireDefensible?: boolean },
  ) => {
    const entry = tailorStructuredResume?.experience?.[index];
    if (!entry) return false;
    const typed = newRole.trim();
    if (!typed) return false;
    const current = effectiveExperienceRole(entry, index, tailorFieldOverrides);
    // The app's own proposals land in the form the title rules allow (no
    // posting level or team); a title the person typed lands as typed.
    const trimmed = opts?.requireDefensible ? defensibleRoleTitle(current, typed) : typed;
    if (!trimmed) return false;
    if (titlesEqual(current, trimmed)) return false;
    const head = experienceHeaderLine({ ...entry, role: trimmed });
    setTailorFieldOverride(`exp.${index}.role`, trimmed);
    setTailorFieldOverride(`exp.${index}.head`, head);
    const path = `exp.${index}`;
    setAddressedGapActions((prev) => {
      const existing = prev.findIndex((a) => a.via === "title" && a.entryPath === path);
      const row: AddressedGapAction = {
        id: `title:${path}`,
        label: "Job title",
        type: "qualification",
        appliedText: trimmed,
        originalText: existing >= 0 ? (prev[existing].originalText ?? current) : current,
        via: "title",
        entryPath: path,
      };
      if (existing >= 0) {
        const next = [...prev];
        next[existing] = row;
        return next;
      }
      return [...prev, row];
    });
    return true;
  }, [tailorStructuredResume, tailorFieldOverrides, setTailorFieldOverride]);

  // Debounced Hub save after preview edits (bullet delete/add/reorder, inline
  // field edits). Upserts the same tailor_match row for company+role so Resume
  // Hub reflects the edited résumé without waiting for Re-score.
  useEffect(() => {
    if (!scoreStale) return;
    if (!user?.id) return;
    if (!result?.ratings) return;
    if (studioHandoff) return;

    const t = window.setTimeout(() => {
      const base = tailorStructuredResume;
      if (!base && !(candidateProfile ?? "").trim()) return;
      const withFields = base
        ? applyFieldOverridesToStructured(base, tailorFieldOverrides)
        : null;
      const headline = tailorHeadlineOverride.trim();
      const structured = withFields && headline
        ? { ...withFields, headline }
        : withFields;
      const profile =
        structuredToPlainText(structured) ||
        (candidateProfile ?? "").trim() ||
        structuredUpload?.profile ||
        "";
      if (!profile && !structured) return;

      const effCompany = company.trim() || "—";
      const effRole = role.trim() || "—";
      const folder = result.folder ?? tailorMatchFolder(effCompany, effRole, jd.trim());
      void persistTailorMatch({
        folder,
        company: effCompany,
        role: effRole,
        model,
        ratings: result.ratings!,
        jobDescription: jd.trim(),
        candidateProfile: profile,
        structuredResume: structured,
      });
    }, 900);

    return () => window.clearTimeout(t);
  }, [
    scoreStale,
    user?.id,
    result?.ratings,
    result?.folder,
    studioHandoff,
    tailorStructuredResume,
    tailorFieldOverrides,
    tailorHeadlineOverride,
    candidateProfile,
    structuredUpload?.profile,
    company,
    role,
    jd,
    model,
    persistTailorMatch,
  ]);

  /** A parse of the résumé text the scan was sent. When that text is the
   *  shared résumé, the parse is the base's too; only the job on screen
   *  shows it straight away. */
  const applyStructuredFromAnalyze = useCallback((raw: Record<string, unknown>, profile?: string, onScreen = true) => {
    const sr = normalizeStructuredResume(
      (raw.structuredResume ?? raw.structured_resume) as StructuredResume | null | undefined,
    );
    if (!sr || !isStructuredUsable(sr)) return;
    const prof = (profile ?? candidateProfile ?? "").trim();
    if (!prof) return;
    const doc = { profile: prof, structured: sr };
    setBaseResume((b) => ((b.candidateProfile ?? "").trim() === prof ? { ...b, structuredUpload: doc } : b));
    if (onScreen) setStructuredUpload(doc);
  }, [candidateProfile]);

  const handleAnalyze = useCallback(async () => {
    const effJd = jd.trim();
    const profile = (candidateProfile ?? "").trim();
    if (!effJd) { setAnalyzeError("Please paste a job description first."); return; }
    if (!profile) { setAnalyzeError("Please upload your résumé first."); return; }
    // First-use: ask how the AI should tailor before the first analyze; the
    // modal re-invokes this via handleAnalyzeRef after the choice is saved.
    // Anonymous users get asked too — saveTailoringMode() already persists to
    // localStorage regardless of session, only the Supabase write is skipped.
    if (tailoringMode === null) {
      pendingAnalyzeAfterModeRef.current = true;
      setShowTailoringModal(true);
      return;
    }
    // On the initial analyze, no overrides exist yet — send the structured doc
    // directly when the profile text still matches the upload (no manual edits).
    const initialStructured = tailorStructuredResume && profile === (structuredUpload?.profile ?? "").trim()
      ? applyFieldOverridesToStructured(tailorStructuredResume, tailorFieldOverrides) : null;
    const requestJobId = useTailorWorkspaceStore.getState().activeId;
    const ac = takeJobAbort(jobAbortRef.current, requestJobId, "scan");
    useTailorWorkspaceStore.getState().setInflight(requestJobId, "scan", true);
    setAnalyzing(true);
    appShellSidebar?.collapseSidebar();
    setAnalyzeError(null);
    setError(null);
    saveStatus.resetForNewRun();
    // After the two guards above, so this counts tailor runs that actually
    // start rather than clicks on a form with no JD or no résumé yet.
    trackEvent("tailor_started", { mode: tailoringMode ?? "unknown" });
    try {
      const resp = await apiFetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: ac.signal,
        body: JSON.stringify({
          candidate_profile: profile,
          job_description: effJd,
          // Tailor gets scores/gaps now and writes fixes only when the user
          // requests them. A full 15-bullet rewrite audit here duplicated the
          // later one-by-one fix call and dominated initial latency.
          include_bullet_analysis: false,
          include_structured_resume: !initialStructured,
          ...(initialStructured ? { structured_resume: initialStructured } : {}),
        }),
      });
      if (!resp.ok) {
        const body = await resp.text().catch(() => "");
        let msg = `Analysis failed (HTTP ${resp.status})`;
        try {
          const j = JSON.parse(body) as { error?: string; code?: string; limit?: number };
          if (j?.error) msg = j.error;
          if (resp.status === 429) {
            handleScanError(j);
          }
        } catch {
          /* */
        }
        throw new Error(toUserFriendlyErrorMessage(msg));
      }
      const raw = await resp.json() as Record<string, unknown>;
      handleScanResponse(raw);
      const data = mergeAnalyzeApiJson(raw) as { ratings?: RatingsData; error?: string; bulletAnalysis?: LiveBulletItem[] };
      if (data.error || !data.ratings) throw new Error(data.error ?? "Analysis returned no ratings");
      const analyzedStructured = normalizeStructuredResume(
        (raw.structuredResume ?? raw.structured_resume) as StructuredResume | null,
      );
      applyStructuredFromAnalyze(raw, candidateProfile ?? undefined, tailorJobIsCurrent(requestJobId));
      const linkageStructured = analyzedStructured ?? initialStructured;
      const linkageBullets: LiveBulletItem[] = linkageStructured
        ? [
            ...linkageStructured.experience.flatMap((entry) => entry.bullets),
            ...linkageStructured.projects.flatMap((entry) => entry.bullets),
            ...linkageStructured.education.flatMap((entry) => entry.bullets),
          ]
            .map((bullet) => bullet.trim())
            .filter(Boolean)
            .map((originalBullet) => ({
              originalBullet,
              score: 100,
              issues: [],
              improvedBullet: "",
            }))
        : [];
      const effCompany = company.trim() || "—";
      const effRole = role.trim() || "—";
      const conceptsFromScan = raw.requirementConcepts ?? raw.requirement_concepts;
      const concepts = Array.isArray(conceptsFromScan) ? conceptsFromScan : [];
      const matchFolder = tailorMatchFolder(effCompany, effRole, effJd);
      const nextResult: GenerationResult = {
        ...EMPTY_RESULT,
        ratings: data.ratings,
        folder: matchFolder,
      };

      if (user?.id) {
        await persistTailorMatch({
          folder: matchFolder,
          company: effCompany,
          role: effRole,
          model,
          ratings: data.ratings,
          jobDescription: effJd,
          candidateProfile,
          structuredResume: analyzedStructured,
        });
      }

      useTailorWorkspaceStore.getState().patch(requestJobId, {
        tailorBulletAnalysis: linkageBullets,
        tailorLineOverrides: {},
        tailorAppliedBulletIndices: [],
        appliedPillPairs: [],
        addressedGaps: [],
        addressedGapActions: [],
        scoreStale: false,
        requirementConcepts: concepts,
        result: nextResult,
        analyzeError: null,
        error: null,
      });
      if (tailorJobIsCurrent(requestJobId)) {
        setTailorBulletAnalysis(linkageBullets);
        setTailorLineOverrides({});
        setTailorAppliedBulletIndices(new Set());
        setAppliedPillPairs([]);
        setAddressedGaps(new Set());
        setAddressedGapActions([]);
        setScoreStale(false);
        setRequirementConcepts(concepts);
        setResult(nextResult);
        // Autocollapse to the icon rail so the résumé preview gets the width;
        // expand via › or the score chip when reviewing gaps.
        setMatchSidebarCollapsed(true);
      }
    } catch (e: unknown) {
      if (e instanceof Error && e.name === "AbortError") return;
      const message = e instanceof Error ? e.message : "Analysis failed";
      useTailorWorkspaceStore.getState().patch(requestJobId, { analyzeError: message });
      if (tailorJobIsCurrent(requestJobId)) setAnalyzeError(message);
    } finally {
      const stillOurs = jobAbortIsCurrent(jobAbortRef.current, requestJobId, "scan", ac);
      releaseJobAbort(jobAbortRef.current, requestJobId, "scan", ac);
      if (stillOurs) {
        useTailorWorkspaceStore.getState().setInflight(requestJobId, "scan", false);
        if (tailorJobIsCurrent(requestJobId)) setAnalyzing(false);
      }
    }
  }, [jd, candidateProfile, company, role, model, user?.id, tailoringMode, tailorStructuredResume, structuredUpload?.profile, applyStructuredFromAnalyze, appShellSidebar, saveStatus, persistTailorMatch]);
  useEffect(() => { handleAnalyzeRef.current = () => { void handleAnalyze(); }; }, [handleAnalyze]);

  /** Re-run JD match ratings on updated plain text (no LaTeX / no ATS folder).
   * Pass bulletsAtApply/overridesAtApply/appliedAtApply when calling from applyGapFixes
   * to avoid stale-closure clobbering the just-applied overrides. */
  const rescoreTailorRatings = useCallback(async (
    profileOverride?: string,
    bulletsAtApply?: LiveBulletItem[],
    overridesAtApply?: Record<number, string>,
    appliedAtApply?: ReadonlySet<number>,
  ) => {
    const effectiveBullets  = bulletsAtApply   ?? tailorBulletAnalysis;
    const effectiveOverrides = overridesAtApply ?? tailorLineOverrides;
    const effectiveApplied   = appliedAtApply   ?? tailorAppliedBulletIndices;
    const prof = (
      profileOverride
      ?? synthesizeProfileWithBulletOverrides(
        candidateProfile ?? "",
        effectiveBullets,
        effectiveOverrides,
      )
    ).trim();
    if (!prof || !jd.trim()) return false;
    // Always send the structured doc with overrides patched in — even after
    // gap fixes change bullets. This skips a backend re-extraction round-trip
    // and ensures the scorer sees exactly the content the user edited.
    const structuredWithFieldOverrides = tailorStructuredResume
      ? applyFieldOverridesToStructured(
          patchStructuredWithOverrides(tailorStructuredResume, effectiveBullets, effectiveOverrides),
          tailorFieldOverrides,
        )
      : null;
    // Headline is not a path override (no `headline` key in fieldOverrides), so
    // it is applied separately onto the field the rating LLM actually reads
    // (_resume_json_for_rating includes `headline`). Experience titles ride on
    // exp.N.head / exp.N.role and are already in structuredWithFieldOverrides.
    const headlineOverride = tailorHeadlineOverride.trim();
    const patchedStructured = structuredWithFieldOverrides && headlineOverride
      ? { ...structuredWithFieldOverrides, headline: headlineOverride }
      : structuredWithFieldOverrides;
    const requestJobId = useTailorWorkspaceStore.getState().activeId;
    const ac = takeJobAbort(jobAbortRef.current, requestJobId, "rescore");
    useTailorWorkspaceStore.getState().setInflight(requestJobId, "rescore", true);
    setTailorRescoring(true);
    try {
      const resp = await apiFetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: ac.signal,
        body: JSON.stringify({
          candidate_profile: prof,
          job_description: jd.trim(),
          include_bullet_analysis: true,
          include_structured_resume: !patchedStructured,
          ...(patchedStructured ? { structured_resume: patchedStructured } : {}),
          addressed_gaps: addressedGapActions,
        }),
      });
      if (!resp.ok) {
        const body = await resp.text().catch(() => "");
        let msg = `Re-check failed (HTTP ${resp.status})`;
        try {
          const j = JSON.parse(body) as { error?: string; code?: string; limit?: number };
          if (j?.error) msg = j.error;
          if (resp.status === 429) {
            handleScanError(j);
          }
        } catch {
          /* */
        }
        // A 429 already has its own scan-limit toast; anything else (a 422 gate
        // refusal, a 5xx) used to vanish and leave a stale score with no reason.
        if (resp.status !== 429 && tailorJobIsCurrent(requestJobId)) {
          setError(toUserFriendlyErrorMessage(msg));
        }
        return false;
      }
      const raw = await resp.json() as Record<string, unknown>;
      handleScanResponse(raw);
      const data = mergeAnalyzeApiJson(raw) as {
        ratings?: RatingsData;
        error?: string;
        bulletAnalysis?: LiveBulletItem[];
      };
      if (data.error || !data.ratings) {
        if (tailorJobIsCurrent(requestJobId)) {
          setError(toUserFriendlyErrorMessage(data.error ?? "Re-check returned no ratings."));
        }
        return false;
      }

      if (tailorJobIsCurrent(requestJobId)) applyStructuredFromAnalyze(raw, prof);

      const mergedRatings = mergeRescorePreservingAddressedGaps(
        data.ratings,
        addressedGaps,
        addressedGapActions,
      );

      const matchFolder =
        result?.folder ?? tailorMatchFolder(company.trim() || "—", role.trim() || "—", jd.trim());
      if (user?.id && matchFolder) {
        const sr = normalizeStructuredResume(
          (raw.structuredResume ?? raw.structured_resume) as StructuredResume | null,
        );
        await persistTailorMatch({
          folder: matchFolder,
          company: company.trim() || "—",
          role: role.trim() || "—",
          model,
          ratings: mergedRatings,
          jobDescription: jd.trim(),
          candidateProfile: prof,
          structuredResume: sr,
        });
      }

      const nextResult = result
        ? { ...result, ratings: mergedRatings, folder: matchFolder ?? result.folder }
        : result;
      const bulletPatch: {
        tailorBulletAnalysis?: LiveBulletItem[];
        tailorLineOverrides?: Record<number, string>;
        tailorAppliedBulletIndices?: number[];
      } = {};
      let remappedOverrides: Record<number, string> | null = null;
      let remappedApplied: Set<number> | null = null;
      let newBullets: LiveBulletItem[] | null = null;
      if (Array.isArray(data.bulletAnalysis) && data.bulletAnalysis.length > 0) {
        newBullets = data.bulletAnalysis;
        remappedOverrides = remapLineOverrides(
          effectiveOverrides,
          effectiveBullets,
          newBullets,
        );
        remappedApplied = new Set<number>();
        for (const oldIdx of effectiveApplied) {
          const oldOrig = effectiveBullets[oldIdx]?.originalBullet ?? "";
          const overrideText = effectiveOverrides[oldIdx] ?? "";
          let newIdx = oldOrig
            ? matchOriginalToBulletIndex(oldOrig, newBullets, prof)
            : -1;
          if (newIdx < 0 && overrideText.trim()) {
            newIdx = matchOriginalToBulletIndex(overrideText, newBullets, prof);
          }
          if (newIdx >= 0) remappedApplied.add(newIdx);
        }
        bulletPatch.tailorBulletAnalysis = newBullets;
        bulletPatch.tailorLineOverrides = remappedOverrides;
        bulletPatch.tailorAppliedBulletIndices = [...remappedApplied];
      }
      if (nextResult) {
        useTailorWorkspaceStore.getState().patch(requestJobId, {
          result: nextResult,
          scoreStale: false,
          ...bulletPatch,
        });
      }
      if (tailorJobIsCurrent(requestJobId)) {
        if (nextResult) setResult(nextResult);
        if (newBullets && remappedOverrides && remappedApplied) {
          setTailorBulletAnalysis(newBullets);
          setTailorLineOverrides(remappedOverrides);
          setTailorAppliedBulletIndices(remappedApplied);
        }
        setScoreStale(false);
        setFixCollisionNotice(null);
        setError(null);
      }
      return true;
    } catch (e: unknown) {
      if (e instanceof Error && e.name === "AbortError") return false;
      return false;
    } finally {
      const stillOurs = jobAbortIsCurrent(jobAbortRef.current, requestJobId, "rescore", ac);
      releaseJobAbort(jobAbortRef.current, requestJobId, "rescore", ac);
      if (stillOurs) {
        useTailorWorkspaceStore.getState().setInflight(requestJobId, "rescore", false);
        if (tailorJobIsCurrent(requestJobId)) setTailorRescoring(false);
      }
    }
  }, [
    candidateProfile, jd, company, role, model, user?.id, result?.folder,
    tailorBulletAnalysis, tailorLineOverrides, addressedGaps, addressedGapActions,
    tailorAppliedBulletIndices, tailorStructuredResume, structuredUpload?.profile, applyStructuredFromAnalyze,
    persistTailorMatch, tailorFieldOverrides, tailorHeadlineOverride,
  ]);

  /** Plain text with tailor bullet overrides applied (for gap-fix API + rescoring). */
  const effectiveCandidateProfile = useMemo(
    () => synthesizeProfileWithBulletOverrides(
      candidateProfile ?? "",
      tailorBulletAnalysis,
      tailorLineOverrides,
    ),
    [candidateProfile, tailorBulletAnalysis, tailorLineOverrides],
  );

  /**
   * The grade's action is IMPROVEMENT, not re-measurement (founder-directed
   * 2026-08-15: "instead of recheck it should be improve, and call the ats
   * analysis api directly and lead to that page"). A scan spent re-checking
   * bought a fresher verdict; the same scan spent here runs the full ATS
   * analysis on the CURRENT tailored text (applied fixes included) and lands
   * on the Analyze results page, which is where the per-bullet fixes live.
   * The persisted row also becomes the working résumé Jobs/Boost rank on.
   *
   * Navigation happens before the response. The Analyze page adopts the run
   * and shows its loader; waiting here and pushing only once an id exists is
   * the jump the user sees when the report is already done.
   */
  const [improveBusy, setImproveBusy] = useState(false);
  // State lags a second click in the same turn. The lock is what actually
  // stops two scans; improveBusy only updates the button.
  const improveLock = useRef(false);
  const improveViaAnalyze = useCallback(() => {
    if (improveLock.current) return;
    const resumeText = effectiveCandidateProfile.trim();
    if (!resumeText) {
      setAnalyzeError("Upload a résumé before running this scan.");
      return;
    }
    improveLock.current = true;
    setImproveBusy(true);
    setAnalyzeError(null);
    const structured = tailorStructuredResume
      ? applyFieldOverridesToStructured(
          patchStructuredWithOverrides(tailorStructuredResume, tailorBulletAnalysis, tailorLineOverrides),
          tailorFieldOverrides,
        )
      : null;
    const fileName = [company?.trim(), role?.trim()].filter(Boolean).join(" · ") || "Tailored resume";
    const release = () => {
      improveLock.current = false;
      setImproveBusy(false);
    };
    try {
      startAnalyzeAndOpen(async () => {
        try {
          const resp = await apiFetch("/api/analyze-rescore", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              resume_text: resumeText,
              ...(structured ? { structured_resume: structured } : {}),
              source_filename: fileName,
            }),
          });
          const data: unknown = await resp.json().catch(() => ({}));
          const id = rescoreAnalysisId(data);
          const saved = resp.ok && !rescoreBodyHasScore(data) && id
            ? await fetchAnalysisById(id)
            : null;
          return rescoreBodyToOutcome(resp.status, data, fileName, saved);
        } catch (e) {
          return {
            ok: false,
            status: 0,
            json: { error: e instanceof Error ? e.message : "Couldn't run the scan. Try again." },
            fileName,
          };
        }
      }, () => {
        router.push("/?view=analyze");
      });
    } catch (e) {
      // The scan slot was not booked, or the route change threw before the
      // tailor view unmounted. Leave the button clickable and say why.
      release();
      setAnalyzeError(e instanceof Error ? e.message : "Couldn't open the report. Try again.");
    }
  }, [tailorStructuredResume, tailorBulletAnalysis, tailorLineOverrides,
      tailorFieldOverrides, effectiveCandidateProfile, company, role, router]);

  const tailorPreviewBullets = tailorBulletAnalysis;

  const tailorGapFixHighlights = useMemo(
    () => (gapFixPanel?.suggestions ?? []).map((s) => s.original).filter(Boolean),
    [gapFixPanel?.suggestions],
  );

  const gapFixTargetIndices = useMemo(() => {
    if (!gapFixPanel?.suggestions.length) return [];
    return gapFixTargetBulletIndices(
      gapFixPanel.suggestions,
      tailorBulletAnalysis,
      effectiveCandidateProfile,
    );
  }, [gapFixPanel, tailorBulletAnalysis, effectiveCandidateProfile]);

  /** Found JD keywords (direct + contextual) → inline pills on the Tailor preview. */
  const keywordHighlightTerms = useMemo(() => {
    const kw = result?.ratings?.keywords;
    if (!kw) return [] as string[];
    const direct = kw.direct_skills?.found ?? kw.found ?? [];
    const contextual = (kw.contextual?.found ?? []).map((c) =>
      typeof c === "string" ? c : String(c?.keyword ?? ""),
    );
    return [...direct, ...contextual].map((t) => String(t ?? "").trim()).filter(Boolean);
  }, [result?.ratings?.keywords]);

  /** suggestion id → bullet index, for linking a card to the line it edits. */
  const gapFixBulletMap = useMemo(() => {
    if (!gapFixPanel?.suggestions.length) return new Map<string, number>();
    return gapFixTargetBulletMap(
      gapFixPanel.suggestions,
      tailorBulletAnalysis,
      effectiveCandidateProfile,
    );
  }, [gapFixPanel, tailorBulletAnalysis, effectiveCandidateProfile]);

  /**
   * What the user is currently working on, as ONE value.
   *
   * Deliberately not two synced fields. Two suggestions can target the same
   * bullet, so index → id is not a function: a pair of effects writing each
   * other settles on the FIRST suggestion for that bullet, meaning clicking
   * card B reliably lights up card A. Modelling the event instead and deriving
   * both projections keeps the ambiguous case honest and removes the loop.
   */
  const [rawTailorSelection, setRawTailorSelection] = useState<
    ({ kind: "gapfix"; id: string } | { kind: "bullet"; idx: number }) & { forPanel: unknown } | null
  >(null);

  /**
   * Stale selections are DERIVED away rather than cleared in an effect.
   *
   * A held bullet index points at a different line once registerGapFixBullet
   * appends synthetic bullets during an apply, so the mirror frame would frame
   * the wrong row. Tagging the selection with the panel + analysis it belongs
   * to and ignoring it when either changes gets that for free, with no
   * setState-in-effect and no extra render.
   */
  const selectionOwner = gapFixPanel ?? tailorBulletAnalysis;
  const tailorSelection = rawTailorSelection?.forPanel === selectionOwner ? rawTailorSelection : null;
  const setTailorSelection = useCallback(
    (next: { kind: "gapfix"; id: string } | { kind: "bullet"; idx: number } | null) => {
      setRawTailorSelection(next ? { ...next, forPanel: selectionOwner } : null);
    },
    [selectionOwner],
  );

  const tailorSelectedBulletIdx = useMemo(() => {
    if (!tailorSelection) return null;
    if (tailorSelection.kind === "bullet") return tailorSelection.idx;
    return gapFixBulletMap.get(tailorSelection.id) ?? null;
  }, [tailorSelection, gapFixBulletMap]);

  /** Every card sitting on the selected bullet, so a 1:N target rings them all. */
  const activeGapFixIds = useMemo(() => {
    if (!tailorSelection) return new Set<string>();
    if (tailorSelection.kind === "gapfix") return new Set([tailorSelection.id]);
    const ids = new Set<string>();
    for (const [id, idx] of gapFixBulletMap) {
      if (idx === tailorSelection.idx) ids.add(id);
    }
    return ids;
  }, [tailorSelection, gapFixBulletMap]);

  /**
   * The bullet text a card is really editing right now.
   *
   * Prefers the applied preview override over the suggestion's quoted
   * `original`, which was captured against the pristine résumé and goes stale
   * the moment another fix lands on the same line.
   */
  const gapFixBulletText = useCallback((suggestionId: string): string | undefined => {
    const idx = gapFixBulletMap.get(suggestionId);
    if (idx === undefined) return undefined;
    return tailorLineOverrides[idx] ?? tailorBulletAnalysis[idx]?.originalBullet;
  }, [gapFixBulletMap, tailorLineOverrides, tailorBulletAnalysis]);

  const getSuggestions = useCallback(async (
    focusGaps?: Array<{ name: string; score: number }>,
  ) => {
    let effJd = jd.trim();
    if (!effJd && studioHandoff) {
      effJd = (candidateProfile ?? "").trim()
        ? "No specific job — optimize structure and measurable impact for a general application."
        : "No specific job posting yet.";
    }
    if (!effJd) { setSuggestError("Please paste a job description first."); return; }
    if (!candidateProfile) { setSuggestError("Please upload your resume first."); return; }

    const jdKey = effJd.trim();
    const reuseGate = suggestResearchReuseGateRef.current;
    const canReuseResearch =
      !!reuseGate &&
      reuseGate.jd === jdKey &&
      reuseGate.digest.trim().length >= 40;
    const reuseResearchBody = canReuseResearch
      ? {
          reuse_research_digest: reuseGate.digest.slice(0, 4800),
          reuse_research_queries: reuseGate.queries,
          reuse_research_sources: reuseGate.sources,
        }
      : {};

    const ac = takeJobAbort(jobAbortRef.current, useTailorWorkspaceStore.getState().activeId, "suggest");
    const requestJobId = useTailorWorkspaceStore.getState().activeId;
    useTailorWorkspaceStore.getState().setInflight(requestJobId, "suggest", true);

    resetSuggestions();       // reset first — clears stale data (also resets loading to false)
    setSuggestLoading(true);  // set loading AFTER reset so it isn't wiped
    setSuggestError(null);
    scrollBuilderToTop("auto");

    setSuggestResearchQueries([]);
    setSuggestResearchSources([]);
    setSuggestResearchDigest("");

    try {
      const resp = await apiFetch("/api/suggest-changes-stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          candidate_profile: candidateProfile,
          job_description: effJd,
          ...reuseResearchBody,
          ...(focusGaps && focusGaps.length > 0 ? { focus_gaps: focusGaps } : {}),
        }),
        signal: ac.signal,
      });

      if (!resp.ok) {
        const ct = resp.headers.get("content-type") ?? "";
        const body = await resp.text().catch(() => "");
        if (!ct.includes("application/json")) {
          throw new Error(messageForNonJsonApiFailure(resp.status, body));
        }
        let msg = `HTTP ${resp.status}`;
        try {
          const j = JSON.parse(body) as { error?: string };
          if (j?.error) msg = j.error;
          else if (body.trim()) msg = body.trim().slice(0, 400);
        } catch {
          if (body.trim()) msg = body.trim().slice(0, 400);
        }
        throw new Error(toUserFriendlyErrorMessage(msg));
      }
      if (!resp.body) throw new Error("No response body");

      let sawCoachDone = false;
      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          let ev: {
            event?: string;
            msg?: string;
            text?: string;
            summary?: string;
            strategic_tips?: unknown;
            interview_questions?: unknown;
            suggestions?: unknown;
            research_queries?: string[];
            research_sources?: { title?: string | null; url?: string }[];
            research_digest?: string;
          };
          try { ev = JSON.parse(line.slice(6)); } catch { continue; }

          switch (ev.event) {
            case "status":
              break;
            case "research": {
              const rq = Array.isArray(ev.research_queries)
                ? ev.research_queries.filter((q): q is string => typeof q === "string")
                : [];
              const rs = Array.isArray(ev.research_sources)
                ? ev.research_sources
                    .filter((s): s is { title?: string | null; url: string } => s && typeof s.url === "string")
                    .map(s => ({ title: s.title ?? null, url: s.url }))
                : [];
              const digest = typeof ev.research_digest === "string" ? ev.research_digest : "";
              useTailorWorkspaceStore.getState().patch(requestJobId, {
                suggestResearchQueries: rq,
                suggestResearchSources: rs,
                suggestResearchDigest: digest,
              });
              if (!tailorJobIsCurrent(requestJobId)) break;
              setSuggestResearchQueries(rq);
              setSuggestResearchSources(rs);
              setSuggestResearchDigest(digest);
              useSuggestionsStore.getState().incrementStep();
              useSuggestionsStore.getState().incrementStep();
              useSuggestionsStore.getState().incrementStep();
              break;
            }
            case "coach_delta": {
              if (!tailorJobIsCurrent(requestJobId)) break;
              const t = typeof ev.text === "string" ? ev.text : "";
              if (!t) break;
              appendSuggestStream(t);
              break;
            }
            case "coach_done": {
              sawCoachDone = true;
              const list = Array.isArray(ev.suggestions)
                ? ev.suggestions.filter(isSuggestionRecord)
                : [];
              const summary = typeof ev.summary === "string" ? ev.summary : "";
              const tips = parseStrategicTips(ev.strategic_tips);
              const questions = parseInterviewQuestions(ev.interview_questions);
              const rq = Array.isArray(ev.research_queries)
                ? ev.research_queries.filter((q): q is string => typeof q === "string")
                : [];
              const rs = Array.isArray(ev.research_sources)
                ? ev.research_sources
                    .filter((s): s is { title?: string | null; url: string } => s && typeof s.url === "string")
                    .map(s => ({ title: s.title ?? null, url: s.url }))
                : [];
              const digestDone = typeof ev.research_digest === "string" ? ev.research_digest : "";
              useTailorWorkspaceStore.getState().patch(requestJobId, {
                suggestions: {
                  ...emptySuggestionsSnapshot(),
                  suggestions: list,
                  summary,
                  strategicTips: tips,
                  interviewQuestions: questions,
                },
                suggestResearchQueries: rq,
                suggestResearchSources: rs,
                suggestResearchDigest: digestDone,
              });
              if (!tailorJobIsCurrent(requestJobId)) break;
              hydrateSuggestions(list, summary, tips, questions);
              setSuggestResearchQueries(rq);
              setSuggestResearchSources(rs);
              setSuggestResearchDigest(digestDone);
              if (digestDone.trim().length >= 40) {
                suggestResearchReuseGateRef.current = {
                  jd: jdKey,
                  digest: digestDone.trim(),
                  queries: rq,
                  sources: rs,
                };
              }
              break;
            }
            case "error":
              throw new Error(toUserFriendlyErrorMessage(typeof ev.msg === "string" ? ev.msg : "Suggestions failed."));
            default:
              break;
          }
        }
      }
      if (!sawCoachDone && !ac.signal.aborted) {
        throw new Error("The suggestions stream ended unexpectedly. Please try again.");
      }
    } catch (e: unknown) {
      if (e instanceof Error && e.name === "AbortError") return;
      const message = toUserFriendlyErrorMessage(e instanceof Error ? e.message : String(e));
      useTailorWorkspaceStore.getState().patch(requestJobId, {
        suggestions: { ...emptySuggestionsSnapshot(), error: message },
      });
      if (tailorJobIsCurrent(requestJobId)) setSuggestError(message);
    } finally {
      const stillOurs = jobAbortIsCurrent(jobAbortRef.current, requestJobId, "suggest", ac);
      releaseJobAbort(jobAbortRef.current, requestJobId, "suggest", ac);
      if (stillOurs) {
        useTailorWorkspaceStore.getState().setInflight(requestJobId, "suggest", false);
        if (tailorJobIsCurrent(requestJobId)) setSuggestLoading(false);
      }
    }
  }, [jd, candidateProfile, studioHandoff, hydrateSuggestions, appendSuggestStream, setSuggestLoading, setSuggestError, resetSuggestions, scrollBuilderToTop]);

  const patchSuggestionSuggested = useSuggestionsStore((s) => s.updateSuggested);

  const mergeProfileFromLastExtract = useCallback(() => {
    const text = lastResumeExtractRef.current.trim();
    if (!text) return;
    const hints = extractProfileHintsFromResumeText(text);
    const cur = loadProfile();
    const { next } = mergeProfilePreferEmpty(cur, hints);
    saveProfile(next);
    void upsertUserProfile(next);
    router.push("/profile");
  }, [router]);

  const handlePdfUpload = useCallback(async (file: File) => {
    if (!isResumeUploadFile(file)) {
      clearUploadError();
      const ext = (file.name || "").split(".").pop()?.toLowerCase() ?? "";
      setUploadTypeError(ext
        ? `"${ext.toUpperCase()}" files aren't supported — please upload a PDF or Word document.`
        : "Please upload a PDF or Word document (.pdf, .docx).");
      return;
    }
    setUploadTypeError(null);
    setProfileSyncUpsell(null);
    try {
      const { text, extractedText, resumeHeader, structuredResume } = await uploadResume(file);
      const previewText = (extractedText || text).trim();
      setResumeHeaderLines(resumeHeader);
      setUploadedFileName(file.name);
      lastResumeExtractRef.current = previewText;
      const normalized = normalizeStructuredResume(structuredResume);
      adoptBaseResume({
        candidateProfile: previewText,
        structuredUpload:
          normalized && isStructuredUsable(normalized)
            ? { profile: previewText, structured: normalized }
            : null,
      });

      if (sourcePdfBlobUrlRef.current) {
        URL.revokeObjectURL(sourcePdfBlobUrlRef.current);
        sourcePdfBlobUrlRef.current = null;
      }
      if (file.type.includes("pdf")) {
        const blobUrl = URL.createObjectURL(file);
        sourcePdfBlobUrlRef.current = blobUrl;
        setSourcePdfBlobUrl(blobUrl);

        // Persist as base64 data URL so the preview survives page refresh
        const reader = new FileReader();
        reader.onload = (ev) => {
          const dataUrl = ev.target?.result;
          if (typeof dataUrl === "string") {
            setUploadedPdfDataUrl(dataUrl);  // triggers session save via useEffect
          }
        };
        reader.readAsDataURL(file);
      } else {
        setSourcePdfBlobUrl(null);
        setUploadedPdfDataUrl(null);
      }

      const hints = extractProfileHintsFromResumeText(previewText);
      const hintedKeys = Object.keys(hints).filter(k => String((hints as Record<string, unknown>)[k] ?? "").trim());
      const hintedCount = hintedKeys.length;
      if (hintedCount === 0) {
        setProfileSyncUpsell(null);
      } else if (getProfileAutofillFromUpload()) {
        const cur = loadProfile();
        const { next, filled } = mergeProfilePreferEmpty(cur, hints);
        saveProfile(next);
        void upsertUserProfile(next);
        const filledLabels = filled.map(f => PROFILE_FIELD_LABELS[f] ?? String(f));
        setProfileSyncUpsell({ autoFilled: true, filledLabels, hintedCount });
      } else {
        setProfileSyncUpsell({ autoFilled: false, filledLabels: [], hintedCount });
      }
    } catch {
      // uploadError is set by useUploadResume hook automatically
    } finally {
      void 0; // loading managed by useUploadResume
    }
  }, [adoptBaseResume]);

  const generate = useCallback(async (): Promise<GeneratePdfOutcome | null> => {
    const requestJobId = useTailorWorkspaceStore.getState().activeId;
    const ac = takeJobAbort(jobAbortRef.current, requestJobId, "generate");
    useTailorWorkspaceStore.getState().setInflight(requestJobId, "generate", true);
    const publishAcc = (next: GenerationResult) => {
      useTailorWorkspaceStore.getState().patch(requestJobId, {
        result: next,
        preview: next.latexPreview,
      });
      if (tailorJobIsCurrent(requestJobId)) setResult(next);
    };

    setGenerating(true);
    setError(null);
    setStatusMsg("Connecting…");
    if (!(suggestions?.length)) scrollBuilderToTop("smooth");

    let effCompany = company.trim();
    let effRole    = role.trim();
    let effJd      = jd.trim();

    if (studioHandoff) {
      if (!effCompany) effCompany = "General application";
      if (!effRole) effRole = "Open role";
      if (!effJd) {
        const cp = (candidateProfile ?? "").trim();
        effJd = cp
          ? `Layout pass: apply the selected résumé template to the profile below. Preserve employers, titles, and dates; tighten wording only where needed for clarity. Output complete LaTeX for the document body.\n\n---\n${cp.slice(0, 6000)}`
          : "Layout pass: produce a polished résumé from the uploaded profile text using the selected template.";
      }
    }

    // If the user pasted a URL but any of the fields is empty, auto-import first.
    if (jobUrl.trim() && (!effCompany || !effRole || !effJd)) {
      setStatusMsg("Reading the job posting…");
      const extracted = await importFromUrl();
      if (extracted) {
        if (!effCompany && extracted.company)         effCompany = extracted.company.trim();
        if (!effRole    && extracted.role)            effRole    = extracted.role.trim();
        if (!effJd      && extracted.job_description) effJd      = extracted.job_description.trim();
      }
    }

    // If company/role are still missing but we have a JD, try to infer them from the text.
    if (!effCompany && effJd) {
      const m = effJd.match(/\bat\s+([A-Z][A-Za-z0-9\s&.,'-]{1,40}?)(?:\s*[,\n(]|$)/);
      effCompany = m?.[1]?.trim() ?? "";
      if (effCompany) {
        if (tailorJobIsCurrent(requestJobId)) setCompany(effCompany);
        else useTailorWorkspaceStore.getState().patch(requestJobId, { company: effCompany });
      }
    }
    if (!effRole && effJd) {
      const firstLine = effJd.split(/\n/)[0]?.trim() ?? "";
      const m = effJd.match(/(?:role|position|title|job)[:\s]+([A-Za-z][A-Za-z\s/-]{2,50}?)(?:\s*[,\n(]|$)/i);
      effRole = m?.[1]?.trim() || (firstLine.length < 60 ? firstLine : "");
      if (effRole) {
        if (tailorJobIsCurrent(requestJobId)) setRole(effRole);
        else useTailorWorkspaceStore.getState().patch(requestJobId, { role: effRole });
      }
    }

    // Collect whatever's still missing and ask for just those.
    const missing: string[] = [];
    if (!effCompany) missing.push("company");
    if (!effRole)    missing.push("role");
    if (!effJd)      missing.push("job description");
    if (missing.length) {
      const label =
        missing.length === 1 ? missing[0]
        : missing.length === 2 ? `${missing[0]} and ${missing[1]}`
        : `${missing.slice(0, -1).join(", ")}, and ${missing[missing.length - 1]}`;
      const message = jobUrl.trim()
        ? `We couldn't pull the ${label} from that link. Please fill it in manually.`
        : `Please fill in the ${label}.`;
      useTailorWorkspaceStore.getState().patch(requestJobId, {
        error: message,
        ...(!studioHandoff ? { result: null, preview: "" } : {}),
      });
      releaseJobAbort(jobAbortRef.current, requestJobId, "generate", ac);
      useTailorWorkspaceStore.getState().setInflight(requestJobId, "generate", false);
      if (tailorJobIsCurrent(requestJobId)) {
        setError(message);
        if (!studioHandoff) setResult(null);
        setGenerating(false);
        setStatusMsg("");
      }
      return null;
    }

    if (tailorJobIsCurrent(requestJobId)) {
      setStatusMsg("Connecting…");
      setPreview("");
      setJdKeywords(extractJdKeywords(effJd));
      setSearchQueries([]);
      setSearchSources([]);
      setStorageFailures([]);
    } else {
      useTailorWorkspaceStore.getState().patch(requestJobId, {
        preview: "",
        jdKeywords: extractJdKeywords(effJd),
      });
    }
    const digestTrim = suggestResearchDigest.trim();

    if (!studioHandoff) {
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      });
      if (tailorJobIsCurrent(requestJobId)) {
        setResult({ ...EMPTY_RESULT, baseFolder, baseLoaded: baseFolder ? null : false });
      }
    }

    const acceptedList = (suggestions ?? []).filter(s => acceptedIds.has(s.id)).map(s => ({
      id: s.id,
      section: s.section,
      original: s.original,
      suggested: s.suggested,
      reason: s.reason,
    }));
    const tailorBodyWithAi = acceptedList.length > 0;
    const acc: GenerationResult =
      studioHandoff && result?.folder
        ? {
            ...result,
            latexPreview: "",
            diff: [],
            adds: 0,
            removes: 0,
            rationales: [],
            sources: [],
          }
        : { ...EMPTY_RESULT, baseFolder, baseLoaded: baseFolder ? null : false };

    try {
      const resp = await apiFetch("/api/generate-stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: ac.signal,
        body: JSON.stringify({
          company: effCompany, role: effRole, job_description: effJd,
          model, base_folder: baseFolder,
          // JD tailor flow uses one fixed ATS layout on the server — layout choice is only for template / PDF studio.
          reference_folder: styleReferenceFolder,
          candidate_profile: candidateProfile ?? "",
          accepted_suggestions: acceptedList.length > 0 ? acceptedList : undefined,
          user_id: user?.id ?? null,
          layout_compile: studioHandoff,
          ...(digestTrim ? { suggest_research_digest: suggestResearchDigest } : {}),
          post_suggestion_coach_run: !studioHandoff && Array.isArray(suggestions) && suggestions.length > 0,
          tailor_body_with_ai: tailorBodyWithAi,
          use_jinja_renderer: true,
          user_email: user?.email ?? null,
          // Pass the pre-parsed structured resume from the upload step so the backend
          // can skip redundant LLM re-extraction when the profile text is the same.
          ...(tailorStructuredResume ? { structured_resume: applyFieldOverridesToStructured(tailorStructuredResume, tailorFieldOverrides) } : {}),
        }),
      });

      if (!resp.ok) {
        const ct = resp.headers.get("content-type") ?? "";
        const body = await resp.text().catch(() => "");
        if (!ct.includes("application/json")) {
          throw new Error(messageForNonJsonApiFailure(resp.status, body));
        }
        let msg = `HTTP ${resp.status}`;
        try {
          const j = JSON.parse(body) as { error?: string };
          if (j?.error) msg = j.error;
          else if (body.trim()) msg = body.trim().slice(0, 400);
        } catch {
          if (body.trim()) msg = body.trim().slice(0, 400);
        }
        throw new Error(toUserFriendlyErrorMessage(msg));
      }
      if (!resp.body)  throw new Error("No response body");

      const reader  = resp.body.getReader();
      const decoder = new TextDecoder();
      let   buf     = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          let ev: SSEEvent;
          try { ev = JSON.parse(line.slice(6)); } catch { continue; }

          switch (ev.event) {
            case "status":
              if (tailorJobIsCurrent(requestJobId)) setStatusMsg(ev.msg);
              break;
            case "chunk":
              acc.latexPreview += ev.text;
              if (tailorJobIsCurrent(requestJobId)) setPreview(p => p + ev.text);
              break;
            case "structured_doc": {
              // Already tailored to this job's posting: it becomes this job's
              // copy of the résumé, never the shared one. A job left mid-stream
              // still gets it, in the store.
              if (ev.data && typeof ev.data === "object") {
                const normalized = normalizeStructuredResume(ev.data as unknown as StructuredResume);
                if (normalized && isStructuredUsable(normalized)) {
                  if (tailorJobIsCurrent(requestJobId)) {
                    setStructuredUpload({
                      profile: (candidateProfile ?? "").trim(),
                      structured: normalized,
                    });
                  } else {
                    useTailorWorkspaceStore.getState().patch(requestJobId, {
                      tailoredResume: tailorResumeFromGenerated(candidateProfile, normalized),
                    });
                  }
                }
              }
              break;
            }
            case "sources": {
              const urls = ev.urls as Source[];
              acc.sources = urls;
              if (!tailorJobIsCurrent(requestJobId)) break;
              // Grounding sometimes arrives only in the final `sources` bundle — mirror into
              // the live web research panel so users still see cited pages when SSE had no search_source chunks.
              for (const u of urls) {
                if (u?.url) {
                  setSearchSources(ss =>
                    ss.some(s => s.url === u.url) ? ss : [...ss, { title: u.title ?? null, url: u.url }],
                  );
                }
              }
              break;
            }
            case "search_query":
              if (tailorJobIsCurrent(requestJobId)) {
                setSearchQueries(qs => qs.includes(ev.query) ? qs : [...qs, ev.query]);
              }
              break;
            case "search_source":
              if (tailorJobIsCurrent(requestJobId)) {
                setSearchSources(ss => ss.some(s => s.url === ev.url) ? ss : [...ss, { title: ev.title, url: ev.url }]);
              }
              break;
            case "base":
              acc.baseFolder = ev.folder;
              acc.baseLoaded = ev.loaded;
              break;
            case "diff":    acc.diff = ev.data as DiffLine[]; acc.adds = ev.adds; acc.removes = ev.removes; break;
            case "rationales": acc.rationales = ev.data as ChangeRationale[]; break;
            case "ratings":
              acc.ratings = ev.data as RatingsData;
              publishAcc({ ...acc });
              break;
            case "saved":
              acc.folder = ev.folder; acc.texPath = ev.tex_path;
              publishAcc({ ...acc }); // Show result card immediately
              break;
            case "pdf":
              acc.pdfUrl = /^https?:\/\//.test(ev.url) ? ev.url : apiUrl(ev.url);
              publishAcc({ ...acc }); // Update PDF button in-place
              break;
            case "storage":
              if (!ev.stored && tailorJobIsCurrent(requestJobId)) {
                console.warn(`Supabase Storage did not store ${ev.artifact}: ${ev.reason ?? "unknown reason"}`);
                setStorageFailures(fs => [...fs, { artifact: ev.artifact, reason: ev.reason ?? "unknown reason" }]);
              }
              break;
            case "done":
              if (acc.folder) {
                try {
                  // Wait for library row so Share and /api/share/{folder} succeed immediately after.
                  await upsertResume(
                    acc.folder,
                    effCompany,
                    effRole,
                    model,
                    acc.texPath ?? "",
                    acc.pdfUrl,
                    acc.ratings,
                    effJd,
                    {
                      renderer: "structured",
                      schemaVersion: 1,
                      appliedPatch: acceptedList.length > 0
                        ? { edits: acceptedList, source: "accepted_suggestions" }
                        : null,
                    },
                  );
                } catch (e: unknown) {
                  const msg = e instanceof Error ? e.message : String(e);
                  const isDuplicateFolder =
                    /duplicate key value/i.test(msg) && /resumes_folder_key/i.test(msg);

                  // Non-fatal: row already exists for this folder; keep generation success path.
                  if (isDuplicateFolder) {
                    console.warn("upsertResume duplicate resumes.folder; continuing", {
                      folder: acc.folder,
                    });
                  } else {
                    console.error("upsertResume (library row)", e);
                    if (tailorJobIsCurrent(requestJobId)) {
                      setError("Resume generated, but we couldn't refresh your library right now. Please try again.");
                    }
                  }
                }
                if (tailorJobIsCurrent(requestJobId)) setBaseFolder(acc.folder);
              }
              publishAcc({ ...acc });
              if (tailorJobIsCurrent(requestJobId)) {
                setGenerating(false);
                setStatusMsg("");
              }
              break;
            case "error": throw new Error(toUserFriendlyErrorMessage(typeof ev.msg === "string" ? ev.msg : String(ev.msg ?? "")));
          }
        }
      }
      if (tailorJobIsCurrent(requestJobId)) {
        setGenerating(false);
        setStatusMsg("");
      }
      if (acc.pdfUrl) {
        const pdfUrl = /^https?:\/\//.test(acc.pdfUrl) ? acc.pdfUrl : apiUrl(acc.pdfUrl);
        return { pdfUrl, folder: acc.folder ?? null };
      }
      return null;
    } catch (e: unknown) {
      if (e instanceof Error && e.name === "AbortError") {
        return null;
      }
      const message = toUserFriendlyErrorMessage(e instanceof Error ? e.message : String(e));
      useTailorWorkspaceStore.getState().patch(requestJobId, { error: message });
      if (tailorJobIsCurrent(requestJobId)) {
        setError(message);
        if (!studioHandoff) {
          setResult((r) => (r && !r.ratings && !r.pdfUrl ? null : r));
        }
        setGenerating(false);
        setStatusMsg("");
      }
      return null;
    } finally {
      const stillOurs = jobAbortIsCurrent(jobAbortRef.current, requestJobId, "generate", ac);
      releaseJobAbort(jobAbortRef.current, requestJobId, "generate", ac);
      if (stillOurs) {
        useTailorWorkspaceStore.getState().setInflight(requestJobId, "generate", false);
        if (tailorJobIsCurrent(requestJobId)) {
          setGenerating(false);
          setStatusMsg("");
        }
      }
    }
  }, [company, role, jd, jobUrl, importFromUrl, baseFolder, candidateProfile, user, styleReferenceFolder, studioHandoff, suggestions, acceptedIds, result, suggestResearchDigest, suggestResearchQueries, suggestResearchSources, scrollBuilderToTop, tailorStructuredResume]);

  /** Template customize: run full compile, then optional blob download + toast. */
  const finalizeLayoutPdf = useCallback(
    async (mode: "save" | "download") => {
      if (generating) return;
      const out = await generate();
      if (!out?.pdfUrl) {
        setCustomizeExportToast(null);
        return;
      }
      const base = out.folder ?? buildResumeFileStem(company, role, candidateProfile);
      if (mode === "download") {
        try {
          await fetchPdfAsDownload(out.pdfUrl, base);
          setCustomizeExportToast("Latest PDF downloaded.");
        } catch {
          window.open(out.pdfUrl, "_blank", "noopener,noreferrer");
          setCustomizeExportToast("Latest PDF opened in a new tab.");
        }
      } else {
        setCustomizeExportToast("PDF saved with your latest layout.");
      }
      window.setTimeout(() => setCustomizeExportToast(null), 5500);
    },
    [generating, generate, company, role, candidateProfile],
  );

  /** Re-upsert library row so POST /api/share/{folder} finds resumes (fixes race or retry after a hiccup). */
  const syncLibraryRowForShare = useCallback(async () => {
    if (!user?.id || !result?.folder) return;
    await upsertResume(
      result.folder,
      company.trim(),
      role.trim(),
      model,
      result.texPath ?? "",
      result.pdfUrl ?? null,
      result.ratings,
      jd.trim() || null,
    );
  }, [user?.id, result, company, role, model, jd]);

  /** Clear result and re-run JD suggestions so user can iterate before re-downloading. */
  const improveResumeAfterResult = useCallback(() => {
    const weakCriteria = (result?.ratings?.criteria ?? [])
      .filter((c) => typeof c.score === "number" && c.score <= 5)
      .map((c) => ({ name: c.name, score: c.score }))
      .slice(0, 8);
    clearTailorJobResult(useTailorWorkspaceStore.getState().activeId);
    setResult(null);
    setPreview("");
    selectSuggestion(null);
    setSuggestError(null);
    void getSuggestions(weakCriteria.length > 0 ? weakCriteria : undefined);
  }, [getSuggestions, selectSuggestion, setSuggestError, result?.ratings?.criteria]);

  /** Call /api/suggest-gap-fix for a single criterion, show micro-panel with targeted bullet rewrites. */
  const handleFixGap = useCallback(async (gap: {
    name: string;
    notes: string;
    type?: AddressedGapAction["type"];
  }) => {
    if (!jd.trim()) return;
    const prof = effectiveCandidateProfile.trim();
    if (!tailorStructuredResume && !prof) {
      setGapFixError(
        "Fix with AI needs résumé text. Upload a PDF or paste your profile, then try again.",
      );
      return;
    }
    if (isGapAddressed(gap.name, addressedGaps, addressedGapActions)) return;
    setGapFixLoading(gap.name);
    setGapFixError(null);
    setGapFixPanel(null);
    try {
      const resp = await apiFetch("/api/suggest-gap-fix", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tailoring_mode: resolveTailoringMode(tailoringMode),
          gap_name: gap.name,
          gap_notes: `${gap.notes}\n\n${inventedBulletPermission(tailoringMode)}`.trim(),
          job_description: jd.trim(),
          // Patch applied gap fixes in FIRST. The backend builds its
          // eligible-bullets whitelist from structured_resume, so sending the
          // pristine doc made every later round rewrite from the original text
          // — and applying that result overwrote the earlier round's clause.
          ...(tailorStructuredResume ? {
            structured_resume: applyFieldOverridesToStructured(
              patchStructuredWithOverrides(tailorStructuredResume, tailorBulletAnalysis, tailorLineOverrides),
              tailorFieldOverrides,
            ),
          } : {}),
          ...(prof ? { candidate_profile: prof } : {}),
        }),
      });
      const data = await resp.json() as {
        suggestions?: unknown[];
        error?: string;
        atsFallback?: boolean;
        targetTerms?: string[];
      };
      if (!resp.ok || data.error) throw new Error(data.error ?? "Gap fix failed");
      const suggs = (Array.isArray(data.suggestions) ? data.suggestions : []) as Array<{
        id: string; section: string; original: string; suggested: string; reason: string; priority: string;
        employer?: string; suggested_role?: string; original_role?: string;
      }>;
      const eligible = attachAggressiveRoleTitle(
        suggs.filter((s) => suggestionIsUsable(s)),
        tailorStructuredResume?.experience ?? [],
        result?.ratings?.job_title?.jd_title ?? "",
        tailoringMode,
      );
      const terms = Array.isArray(data.targetTerms)
        ? data.targetTerms.map((t) => String(t).trim()).filter(Boolean)
        : [];
      const gapType = gap.type ?? "qualification";

      // Full pass: auto-apply every returned insert. No per-card Accept on the
      // résumé — the preview paints pill highlights on the new spans instead.
      if (eligible.length > 0) {
        await applyGapFixesRef.current(eligible, gap.name, {
          closePanel: true,
          gapType,
        });
        return;
      }

      setGapFixPanel({
        gapName: gap.name,
        gapNotes: gap.notes,
        suggestions: [],
        gapType,
        atsFallback: Boolean(data.atsFallback),
        targetTerms: terms,
      });
      setResultsActiveTab("gapfix");
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Could not get gap fixes. Please try again.";
      setGapFixError(msg);
      setGapFixPanel({
        gapName: gap.name,
        gapNotes: gap.notes,
        suggestions: [],
        gapType: gap.type ?? "qualification",
      });
      setResultsActiveTab("gapfix");
    } finally {
      setGapFixLoading(null);
    }
  }, [jd, addressedGaps, addressedGapActions, tailorStructuredResume, tailorFieldOverrides,
      tailorBulletAnalysis, tailorLineOverrides, effectiveCandidateProfile, tailoringMode,
      result?.ratings?.job_title?.jd_title]);

  /**
   * Single-item fetch for the /tailor-2 inline fix flow. Same request as
   * handleFixGap, but RETURNS the rewrite options instead of auto-applying
   * them — the queue row expands around them so the user picks a version.
   */
  const lastGuidanceToolsRef = useRef(new Map<string, string[]>());
  const fetchFixSuggestions = useCallback(async (
    item: QueueItem,
    guidance?: FixGuidance,
  ): Promise<FixSuggestion[]> => {
    if (!jd.trim()) throw new Error("Add a job description first.");
    const prof = effectiveCandidateProfile.trim();
    if (!tailorStructuredResume && !prof) {
      throw new Error("Upload your resume or paste your profile first.");
    }
    const baseNotes =
      item.kind === "qualification" || item.kind === "responsibility"
        ? item.detail
        : `This keyword is missing from the resume. Rewrite one of the most relevant existing bullets to naturally incorporate "${item.name}" without fabricating experience.`;
    // What the user handed over rides in the notes as well as in
    // confirmed_facts: tools they vouch for and a steering line are guidance
    // for the writer, and the facts block is provenance for the validator.
    const notes = [baseNotes, guidanceNotes(guidance)].filter(Boolean).join("\n\n");
    // Remembered per row so the apply step knows which tools the user vouched
    // for when it files them in Skills; the suggestion itself carries only
    // what the server flagged.
    if (guidance?.tools.length) lastGuidanceToolsRef.current.set(item.id, guidance.tools);
    else lastGuidanceToolsRef.current.delete(item.id);
    const fact = factsForRequest(guidance);
    const confirmed = fact ? normalizeConfirmedFacts([fact])[0] : undefined;
    const attemptFetch = async (): Promise<{ usable: FixSuggestion[]; failure: string | null; final?: boolean }> => {
      const resp = await apiFetch("/api/suggest-gap-fix", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tailoring_mode: resolveTailoringMode(tailoringMode),
          gap_name: item.name,
          // What kind of row this is: the server answers the employer's field
          // on a résumé from another field with a summary sentence first.
          gap_kind: item.kind,
          ...(item.reqType ? { gap_type: item.reqType } : {}),
          gap_notes: `${notes}\n\n${inventedBulletPermission(tailoringMode)}`.trim(),
          job_description: jd.trim(),
          // Provenance, not permission: the API uses confirmed facts to decide
          // whether an added number is evidenced, never to withhold a rewrite.
          // Omitted entirely when absent so the request is byte-identical to
          // before the confirm step existed.
          ...(confirmed ? { confirmed_facts: confirmed } : {}),
          // Patched doc, same as handleFixGap: the eligible-bullets whitelist
          // must reflect already-applied fixes or a later apply overwrites them.
          ...(tailorStructuredResume ? {
            structured_resume: applyFieldOverridesToStructured(
              patchStructuredWithOverrides(tailorStructuredResume, tailorBulletAnalysis, tailorLineOverrides),
              tailorFieldOverrides,
            ),
          } : {}),
          ...(prof ? { candidate_profile: prof } : {}),
        }),
      });
      const data = await resp.json() as {
        suggestions?: unknown[];
        error?: string;
        emptyReason?: string;
      };
      if (!resp.ok || data.error) throw new Error(data.error ?? "Couldn't write suggestions. Try again.");
      const list = (Array.isArray(data.suggestions) ? data.suggestions : []) as FixSuggestion[];
      const usable = attachAggressiveRoleTitle(
        list.filter((s) => suggestionIsUsable(s)),
        tailorStructuredResume?.experience ?? [],
        result?.ratings?.job_title?.jd_title ?? "",
        tailoringMode,
      );
      // An empty list has four causes and NONE of them earns a verdict about
      // the résumé — the routing and the reasoning live in
      // lib/gapFixEmptyReason.ts, where they are pinned by tests.
      return {
        usable,
        failure: usable.length ? null : gapFixEmptyError(data.emptyReason),
        final: gapFixFailureIsFinal(data.emptyReason),
      };
    };

    // The server already retries internally with its validators' own reasons;
    // withOneRetryOnFailure (lib/gapFixEmptyReason.ts, where it is test-pinned)
    // adds one fresh client pass on a retryable empty before anything reaches
    // the screen.
    const out = await withOneRetryOnFailure(attemptFetch);
    if (!out.usable.length && out.failure) throw new Error(out.failure);
    return out.usable;
  }, [jd, effectiveCandidateProfile, tailorStructuredResume, tailorBulletAnalysis,
      tailorLineOverrides, tailorFieldOverrides, tailoringMode, result?.ratings?.job_title?.jd_title]);

  /** "See it" on a queue row: frame + scroll the preview bullet. An applied
   *  row resolves through its recorded fix; an open row whose TERM the
   *  document already carries (unbacked/covered/partial-with-verbatim-term)
   *  resolves by finding that term in the current bullet text — the Teal
   *  pattern, founder-approved via the tailor-v8 mockup. Silently no-ops when
   *  neither maps (the queue only renders the affordance where its own
   *  resolver found a target, so a no-op here is the applied-append case the
   *  preview highlight already marks). */
  const seeAppliedItem = useCallback((item: QueueItem) => {
    const idx =
      findAppliedBulletIndex(item.name, addressedGapActions, tailorLineOverrides)
      ?? findTermBulletIndex(item.name, tailorBulletAnalysis, tailorLineOverrides);
    if (idx !== null) setTailorSelection({ kind: "bullet", idx });
  }, [addressedGapActions, tailorLineOverrides, tailorBulletAnalysis, setTailorSelection]);

  /**
   * Take one change back.
   *
   * Dropping the override is the whole revert: the preview, the download and
   * the score-preview text all render from that map, so removing the entry puts
   * the original line back everywhere at once. The queue rows for every
   * requirement riding on that bullet reopen with it — they were only "applied"
   * because of the text we just removed, and leaving them green would be the
   * queue claiming coverage the document no longer has.
   */
  const undoResumeChange = useCallback((change: ResumeChange) => {
    // A skills add reverts through the structured doc, not the override map —
    // there is no bullet to put back, only a term to remove. The receipt
    // clears either way: even if the user already hand-deleted the term, the
    // queue row must reopen, or the log claims a change the document lost.
    if (change.kind === "title") {
      const path = (change.entryPath ?? "").trim();
      const m = /^exp\.(\d+)$/.exec(path);
      if (m) {
        const index = Number(m[1]);
        // The title the change replaced. When the résumé itself already holds
        // a different title (the old page could save a change into it),
        // dropping the overrides would leave that one, so the original is put
        // back as an override instead.
        const original = (change.original ?? "").trim();
        const stored = String(structuredNowRef.current?.experience?.[index]?.role ?? "").trim();
        setTailorFieldOverrides((prev) => {
          const next = { ...prev };
          delete next[`exp.${index}.role`];
          delete next[`exp.${index}.head`];
          if (original && !titlesEqual(original, stored)) next[`exp.${index}.role`] = original;
          return next;
        });
      }
      setAddressedGapActions((prev) =>
        prev.filter((a) => !(a.via === "title" && (a.entryPath ?? "") === path)),
      );
      setScoreStale(true);
      return;
    }
    if (change.kind === "summary") {
      const structured = structuredNowRef.current;
      if (structured) {
        const nextStructured = {
          ...structured,
          summary: withoutSummarySentence(String(structured.summary ?? ""), change.applied),
        };
        const nextProfile = structuredToPlainText(nextStructured) || candidateProfile || "";
        setStructuredUpload({ profile: nextProfile, structured: nextStructured });
        setCandidateProfile(nextProfile);
      }
      const labels = new Set(change.requirements.map((r) => r.trim().toLowerCase()));
      setAddressedGapActions((prev) =>
        prev.filter((a) => !(a.via === "summary" && labels.has(a.label.trim().toLowerCase()))),
      );
      setAddressedGaps((prev) =>
        new Set([...prev].filter((g) => !labels.has(g.trim().toLowerCase()))),
      );
      setScoreStale(true);
      return;
    }
    if (change.kind === "skill") {
      let nextProfile: string | null = null;
      setStructuredUpload((prev) => {
        if (!prev) return prev;
        const res = removeSkill(prev.structured, change.applied);
        if (!res.removed) return prev;
        nextProfile = structuredToPlainText(res.structured) || prev.profile;
        return { profile: nextProfile, structured: res.structured };
      });
      if (nextProfile !== null) setCandidateProfile(nextProfile);
      const term = change.applied.trim().toLowerCase();
      let remaining: AddressedGapAction[] = [];
      setAddressedGapActions((prev) => {
        remaining = prev.filter((a) => {
          if (a.via !== "skills") return true;
          return (a.appliedText ?? a.label).trim().toLowerCase() !== term;
        });
        return remaining;
      });
      // Reopen a queue row only when this skills add was what closed it.
      // A rewrite of a different gap that happened to name this tool keeps
      // its receipt.
      setAddressedGaps((prev) =>
        new Set([...prev].filter((g) => {
          const k = g.trim().toLowerCase();
          if (k !== term) return true;
          return remaining.some((a) => a.label.trim().toLowerCase() === k);
        })),
      );
      setScoreStale(true);
      return;
    }
    // A line the user wrote reverts by removing that text from the entry it
    // was added to. Matched by text, not index: the preview's bullet list was
    // built before the line existed, so there is no index to hold.
    if (change.kind === "added") {
      let nextProfile: string | null = null;
      setStructuredUpload((prev) => {
        if (!prev) return prev;
        const res = removeBulletByText(prev.structured, change.entryPath, change.applied);
        if (!res) return prev;
        nextProfile = structuredToPlainText(res) || prev.profile;
        return { profile: nextProfile, structured: res };
      });
      if (nextProfile !== null) setCandidateProfile(nextProfile);
      const undone = new Set(change.requirements.map((r) => r.trim().toLowerCase()));
      setAddressedGaps((prev) =>
        new Set([...prev].filter((g) => !undone.has(g.trim().toLowerCase()))),
      );
      setAddressedGapActions((prev) =>
        prev.filter((a) => !undone.has(a.label.trim().toLowerCase())),
      );
      setScoreStale(true);
      return;
    }
    // Rebuilt rather than copy-and-`delete`: the compiler cannot see through a
    // mutation here and bails out of memoizing the whole component.
    setTailorLineOverrides((prev) =>
      Object.fromEntries(
        Object.entries(prev).filter(([k]) => Number(k) !== change.bulletIndex),
      ),
    );
    setTailorAppliedBulletIndices((prev) =>
      new Set([...prev].filter((i) => i !== change.bulletIndex)),
    );
    setAppliedPillPairs((prev) =>
      prev.filter((p) => p.applied.trim() !== change.applied.trim()),
    );
    const undone = new Set(change.requirements.map((r) => r.trim().toLowerCase()));
    if (undone.size > 0) {
      setAddressedGaps((prev) =>
        new Set([...prev].filter((g) => !undone.has(g.trim().toLowerCase()))),
      );
      setAddressedGapActions((prev) =>
        prev.filter((a) => !undone.has(a.label.trim().toLowerCase())),
      );
    }
    // The deterministic count was computed against text that no longer exists.
    // Marking it stale is honest; silently keeping the higher number is not.
    setScoreStale(true);
    // `setScoreStale` is not a bare useState setter here, so the compiler
    // cannot infer it as stable; leaving it out skips optimizing this whole
    // component. The structured-write setters joined for the skills branch.
  }, [setStructuredUpload, setCandidateProfile, setAddressedGaps, setAddressedGapActions, setScoreStale]);

  /** Apply exactly one picked (possibly user-edited) suggestion from the queue. */
  /**
   * Write a summary suggestion: the whole summary is replaced by the
   * suggested text, and the receipt holds only the sentence that was added so
   * Undo can take exactly that back.
   */
  const applySummarySentence = useCallback((
    item: { name: string },
    suggestion: { original?: string; added?: string },
    text: string,
  ): boolean => {
    const structured = structuredNowRef.current;
    const nextSummary = text.trim();
    if (!structured || !nextSummary) return false;
    const sentence = addedSummarySentence(suggestion.original ?? "", nextSummary, suggestion.added);
    const nextStructured = { ...structured, summary: nextSummary };
    const nextProfile = structuredToPlainText(nextStructured) || candidateProfile || "";
    // Kept current here too: the bulk pass writes a second sentence before
    // the next render has refreshed the ref.
    structuredNowRef.current = nextStructured;
    setStructuredUpload({ profile: nextProfile, structured: nextStructured });
    setCandidateProfile(nextProfile);
    // A summary edit typed on the preview sits in front of the stored text;
    // the suggestion was written from it, so it is folded in and dropped.
    setTailorFieldOverride("summary", "");
    setAddressedGaps((prev) => new Set([...prev, item.name]));
    setAddressedGapActions((prev) => {
      const id = makeStableGapId(item.name, "keyword");
      const rest = prev.filter((a) => a.id !== id);
      return [...rest, {
        id, label: item.name, type: "keyword", appliedText: sentence,
        via: "summary", originalText: (suggestion.original ?? "").trim(),
      }];
    });
    setScoreStale(true);
    return true;
  }, [candidateProfile, setStructuredUpload, setCandidateProfile, setTailorFieldOverride,
      setAddressedGaps, setAddressedGapActions, setScoreStale]);

  const applyFixSuggestion = useCallback(async (
    item: QueueItem,
    suggestion: FixSuggestion,
    editedText: string | null,
  ) => {
    const chosen = editedText !== null && editedText.trim()
      ? { ...suggestion, suggested: editedText.trim() }
      : suggestion;
    if ((suggestion.target ?? "").trim().toLowerCase() === "summary") {
      applySummarySentence(item, suggestion, chosen.suggested);
      return;
    }
    await applyGapFixesRef.current([chosen], item.name, {
      closePanel: false,
      gapType: item.kind === "contextual" ? "keyword" : item.kind,
      allowRetitle: true,
    });
    // Tools this rewrite brings in: the ones the server flagged as not yet
    // evidenced (aggressive mode ships them at high risk) and the ones the
    // user vouched for, kept only where the applied text actually names them.
    const name = item.name.trim();
    const extra =
      item.kind === "keyword" && name.split(/\s+/).length <= 3 ? [name] : [];
    fileToolsInSkills(collectAppliedTools({
      applied: chosen.suggested,
      unverified: suggestion.unverified_terms,
      vouched: lastGuidanceToolsRef.current.get(item.id) ?? [],
      extra,
    }));
  }, [fileToolsInSkills, applySummarySentence]);

  /**
   * Apply one or more gap-fix suggestions to the HTML preview (Chromium export path — no LaTeX).
   * Patches synthesized plain text, updates the Fixes tab queue, rescoring via /api/analyze.
   */
  const applyGapFixes = useCallback(async (
    items: Array<{
      id: string; section: string; original: string; suggested: string;
      reason: string; priority: string; employer?: string;
      suggested_role?: string; original_role?: string;
      /** Carried onto the receipt so the change log can mark what rests on
       *  the user's word once the version picker's badge is gone. */
      unverified_terms?: string[]; unverified_numerals?: string[];
    }>,
    gapNameOverride?: string,
    opts?: { closePanel?: boolean; gapType?: AddressedGapAction["type"]; allowRetitle?: boolean },
  ) => {
    if (items.length === 0) return;
    setFixCollisionNotice(null);
    const gapName = gapNameOverride ?? gapFixPanel?.gapName ?? "";

    const gapType: AddressedGapAction["type"] = opts?.gapType ?? gapFixPanel?.gapType ?? "qualification";
    const draftedItems = suggestionsWithDrafts(items, gapFixDrafts);
    const appliedText = draftedItems.map((s) => s.suggested).filter(Boolean).join("\n");
    // Collected from the suggestions actually applied, so the change log can
    // mark what rests on the user's word once the version picker's badge is
    // gone. `survivingUnverifiedTerms` drops any the user edited out, so this
    // can over-collect but never over-claim.
    const appliedUnverified = Array.from(
      new Set(
        draftedItems
          .flatMap((s) => [...(s.unverified_terms ?? []), ...(s.unverified_numerals ?? [])])
          .map((t) => String(t).trim())
          .filter(Boolean),
      ),
    );
    const closePanel = opts?.closePanel !== false;
    const appliedIds = new Set(draftedItems.map((s) => s.id));

    if (gapName) {
      setAddressedGaps((prev) => new Set([...prev, gapName]));
      setAddressedGapActions((prev) => {
        const id = makeStableGapId(gapName, gapType);
        if (prev.some((a) => a.id === id)) return prev;
        return [...prev, { id, label: gapName, type: gapType, appliedText, unverifiedTerms: appliedUnverified }];
      });
    }

    const leaveGapFixTab = () => {
      setResultsActiveTab((prev) => {
        if (prev !== "gapfix") return prev;
        if (gapType === "responsibility") return "responsibilities";
        if (gapType === "keyword") return "keywords";
        if (gapType === "qualification") return "qualifications";
        return "overall";
      });
    };

    if (closePanel) {
      setGapFixPanel(null);
      // Clearing gapFixPanel removes the "gapfix" tab from the nav — if it was the
      // active tab, the detail panel would render blank. Switch back to the gap's
      // originating category (or Overall) so the user lands on real content.
      leaveGapFixTab();
    } else {
      const remaining = (gapFixPanel?.suggestions ?? []).filter((s) => !appliedIds.has(s.id));
      if (remaining.length === 0) {
        setGapFixPanel(null);
        leaveGapFixTab();
      } else {
        setGapFixPanel((prev) => (prev ? { ...prev, suggestions: remaining } : null));
      }
    }

    setGapApplyBusy(true);
    try {
      let bullets = tailorBulletAnalysis;
      const nextOverrides = { ...tailorLineOverrides };
      const appliedIndices = new Set<number>();
      const newSuggestions: Array<{
        id: string;
        section: string;
        original: string;
        suggested: string;
        reason: string;
        priority: "high" | "medium" | "low";
        category: "strengthen_impact";
      }> = [];

      // Which suggestions landed on which bullet, so a second one targeting an
      // already-edited bullet can be MERGED rather than overwriting it.
      const perBullet = new Map<number, { original: string; suggestions: string[] }>();
      const unmergeable: string[] = [];
      const invented: Array<{ text: string; employer?: string }> = [];

      for (const s of draftedItems) {
        if (!s.suggested?.trim()) continue;
        if (!s.original?.trim()) {
          invented.push({ text: s.suggested.trim(), employer: s.employer });
          continue;
        }
        const fixId = `gf_${Date.now()}_${s.id}`;
        newSuggestions.push({
          ...s,
          id: fixId,
          priority: (s.priority ?? "high") as "high" | "medium" | "low",
          category: "strengthen_impact",
        });

        const profileForMatch = synthesizeProfileWithBulletOverrides(
          candidateProfile ?? "",
          bullets,
          nextOverrides,
        );
        const resolved = resolveBulletIndexForGapFix(
          s.original,
          s.suggested,
          bullets,
          profileForMatch,
        );
        bullets = resolved.bullets;
        if (resolved.index < 0) continue;

        const slot = perBullet.get(resolved.index);
        if (slot) slot.suggestions.push(s.suggested.trim());
        else perBullet.set(resolved.index, { original: s.original.trim(), suggestions: [s.suggested.trim()] });
      }

      // Each `suggested` was written against the PRISTINE bullet, so applying
      // several to one bullet in sequence means the last writer wins and every
      // earlier addition is silently lost — while every gap still gets marked
      // addressed. Merge the additions instead. When they cannot be merged
      // honestly (one is a real rewrite, not an addition) keep only the first
      // and report the rest, rather than quietly dropping them.
      for (const [index, { original, suggestions: variants }] of perBullet) {
        const priorOverride = nextOverrides[index];
        const base = priorOverride?.trim() || original;
        const all = priorOverride?.trim() && !variants.includes(priorOverride.trim())
          ? [priorOverride.trim(), ...variants]
          : variants;

        const merged = all.length > 1 ? mergeGapFixSuggestions(original, all) : all[0];
        if (merged) {
          nextOverrides[index] = merged;
        } else {
          nextOverrides[index] = all[0];
          if (all.length > 1) unmergeable.push(base);
        }
        appliedIndices.add(index);
      }

      const canAppendStructured = (tailorStructuredResume?.experience?.length ?? 0) > 0;
      for (const { text, employer } of invented) {
        if (canAppendStructured) {
          setStructuredUpload((prev) => {
            if (!prev) return prev;
            const next = applyBulletOpToStructured(prev.structured, {
              entryPath: entryPathForNewBullet(prev.structured, employer),
              action: { type: "add", text },
              pathRemap: {},
            });
            if (!next) return prev;
            return { profile: prev.profile, structured: next };
          });
        } else {
          setCandidateProfile((prev) => appendBulletLine(prev ?? "", text));
        }
        const index = bullets.length;
        bullets = [
          ...bullets,
          { originalBullet: text, score: 0, issues: [], improvedBullet: text },
        ];
        nextOverrides[index] = text;
        perBullet.set(index, { original: text, suggestions: [text] });
        appliedIndices.add(index);
      }

      if (unmergeable.length > 0) {
        const fullBullet = unmergeable[0].replace(/\s+/g, " ").trim();
        const bulletExcerpt = fullBullet.length > 112
          ? `${fullBullet.slice(0, 109).trimEnd()}…`
          : fullBullet;
        setFixCollisionNotice({ count: unmergeable.length, bulletExcerpt });
      }

      setTailorBulletAnalysis(bullets);
      setTailorLineOverrides(nextOverrides);
      if (appliedIndices.size > 0) {
        setTailorAppliedBulletIndices(appliedIndices);
        setAppliedPillPairs((prev) => {
          const next = [...prev];
          for (const [index, { original }] of perBullet) {
            const applied = (nextOverrides[index] ?? "").trim();
            if (!applied) continue;
            const orig = original.trim();
            const existing = next.findIndex((p) =>
              resumeLineMatchesSuggestionOriginal(applied, p.applied)
              || resumeLineMatchesSuggestionOriginal(orig, p.original),
            );
            if (existing >= 0) next[existing] = { original: orig, applied };
            else next.push({ original: orig, applied });
          }
          return next;
        });
      }

      // Applied gap fixes are NOT pushed into the suggestions store any more.
      // They used to be re-injected as `strengthen_impact`, so a fix the user
      // had just applied reappeared as a card in the Polish tab — the same work
      // offered twice, writing the same override map. The gap chip moving to
      // "applied" is the record now.

      // Apply is now LOCAL ONLY — mirror the Analyze flow. The override paints
      // the suggested text into the preview instantly and the gap moves
      // optimistically missing→covered. We do NOT rescore here: the per-apply
      // /api/analyze rescore (with its bullet-index remap + structured
      // re-extract) is what blanked the preview. The user re-runs the real
      // score on demand via the "Re-check match" button (scoreStale below).
      if (gapName) {
        setResult((prev) => {
          if (!prev?.ratings) return prev;
          return { ...prev, ratings: applyOptimisticGapAddressed(prev.ratings, gapName, gapType) };
        });
      }
      if (appliedIndices.size > 0 || gapName) setScoreStale(true);

      // Retitle the role this rewrite sat under ONLY when the caller says the
      // person chose it (`allowRetitle`, set by the one-fix picker whose
      // checkbox they ticked). Bulk and automatic passes never pass it, so
      // "Improve selected" cannot change a job title.
      const experience = tailorStructuredResume?.experience ?? [];
      const retitled = new Set<number>();
      for (const s of opts?.allowRetitle ? draftedItems : []) {
        const role = (s.suggested_role ?? "").trim();
        if (!role || !experience.length) continue;
        const idx = pickExperienceIndex(experience, {
          employer: s.employer,
          currentRole: s.original_role,
          jdTitle: role,
        });
        if (idx < 0 || retitled.has(idx)) continue;
        if (applyExperienceTitleChange(idx, role, { requireDefensible: true })) {
          retitled.add(idx);
        }
      }

      // Clear the green flash after a moment.
      if (appliedIndices.size > 0) {
        window.setTimeout(() => setTailorAppliedBulletIndices(new Set()), 3000);
      }
    } catch {
      /* best effort */
    } finally {
      setGapApplyBusy(false);
    }
  }, [candidateProfile, tailorBulletAnalysis, tailorLineOverrides, suggestions, suggestSummary,
      strategicTips, interviewQuestions, hydrateSuggestions, acceptSuggestion, gapFixPanel, gapFixDrafts,
      addressedGapActions, jd, tailorStructuredResume, applyExperienceTitleChange]);

  applyGapFixesRef.current = applyGapFixes;

  const applyGapFix = useCallback(async (s: {
    id: string; section: string; original: string; suggested: string; reason: string; priority: string;
  }) => {
    await applyGapFixes([s], undefined, { closePanel: false });
  }, [applyGapFixes]);

  const applyAllGapFixes = useCallback(async (
    items: Array<{ id: string; section: string; original: string; suggested: string; reason: string; priority: string }>,
  ) => {
    await applyGapFixes(items, undefined, { closePanel: true });
  }, [applyGapFixes]);

  const skipGapFix = useCallback((s: {
    id: string; section: string; original: string; suggested: string; reason: string; priority: string;
  }) => {
    const gapType: AddressedGapAction["type"] = gapFixPanel?.gapType ?? "qualification";
    const remaining = (gapFixPanel?.suggestions ?? []).filter((x) => x.id !== s.id);
    if (remaining.length === 0) {
      setGapFixPanel(null);
      setResultsActiveTab((tab) => {
        if (tab !== "gapfix") return tab;
        if (gapType === "responsibility") return "responsibilities";
        if (gapType === "keyword") return "keywords";
        if (gapType === "qualification") return "qualifications";
        return "overall";
      });
    } else {
      setGapFixPanel((prev) => (prev ? { ...prev, suggestions: remaining } : null));
    }
    setGapFixDrafts((prev) => {
      if (!(s.id in prev)) return prev;
      const next = { ...prev };
      delete next[s.id];
      return next;
    });
  }, [gapFixPanel]);

  const skillCategories = useMemo(
    () => skillCategoryOptions(tailorStructuredResume),
    [tailorStructuredResume],
  );

  /**
   * Bulk-add bare skills to the Skills section.
   *
   * Deterministic and local: no LLM call, and it edits the skills array rather
   * than a bullet, so it cannot collide with a gap fix the way a bullet rewrite
   * can. Keywords the résumé already lists are reported back as skipped and
   * still marked addressed — the résumé does cover them, which is why nothing
   * was written.
   */
  // Plain function, not useCallback: the React Compiler could not preserve the
  // manual memoization here (it bails on the multi-setState body) and reported
  // it as a lint error. The compiler memoizes this automatically, and the
  // consumer is not React.memo'd, so a fresh identity costs nothing.
  const addSkillsToResume = (keywords: string[], category: string) => {
    if (!tailorStructuredResume || keywords.length === 0) return;
    const { structured, added, skipped } = addSkillsToStructured(
      tailorStructuredResume,
      keywords,
      category,
    );
    const covered = [...added, ...skipped];
    if (covered.length === 0) return;

    if (added.length > 0) {
      setStructuredUpload((prev) => (prev ? { ...prev, structured } : prev));
    }
    setAddressedGaps((prev) => new Set([...prev, ...covered]));
    setAddressedGapActions((prev) => {
      const next = [...prev];
      for (const label of covered) {
        const id = makeStableGapId(label, "keyword");
        if (!next.some((a) => a.id === id)) {
          next.push({ id, label, type: "keyword", appliedText: label });
        }
      }
      return next;
    });
    setResult((prevResult) => {
      if (!prevResult?.ratings) return prevResult;
      let ratings = prevResult.ratings;
      for (const label of covered) {
        ratings = applyOptimisticGapAddressed(ratings, label, "keyword");
      }
      return { ...prevResult, ratings };
    });
    setScoreStale(true);
  };

  const openInterviewPrep = useCallback(() => {
    // /interview-prep is not a public route, so pushing it while signed out
    // lands the visitor on the landing page with no explanation. Ask first.
    if (!user) { openSignIn(); return; }
    prefillPrepFromTailor({
      resumeText: effectiveCandidateProfile,
      structured: tailorStructuredResume
        ? applyFieldOverridesToStructured(tailorStructuredResume, tailorFieldOverrides)
        : null,
      jobDescription: jd,
      company,
      role,
    });
    router.push("/interview-prep/dashboard");
  }, [user, openSignIn, effectiveCandidateProfile, tailorStructuredResume, tailorFieldOverrides, jd, company, role, router]);

  const [fixAllBusy, setFixAllBusy] = useState(false);
  /** Gap names whose batch is still generating during a Fix-everything pass —
   *  the queue UI spins exactly these rows, and each wave clears its own. */
  const [fixAllPendingGaps, setFixAllPendingGaps] = useState<readonly string[]>([]);
  /** Normalized names the last pass actually requested. The queue may only
   *  call a row "not coverable" if its name is in here — otherwise it is
   *  reporting a verdict on work that never happened. */
  const [fixAllAttempted, setFixAllAttempted] = useState<ReadonlySet<string>>(() => new Set());
  // Read once on mount rather than at render: localStorage is unavailable
  // during SSR of the static export, and a lazy initialiser keeps this out of
  // an effect.
  const [fixAllAutoApply, setFixAllAutoApplyState] = useState(() => getFixAllAutoApply());
  const toggleFixAllAutoApply = (on: boolean) => {
    setFixAllAutoApplyState(on);
    setFixAllAutoApply(on);
  };

  /** Items the user explicitly ignored in the /tailor-2 queue (normalized
   *  names). Owned here, not in the panel, so Fix everything skips them too. */
  const [ignoredGapNames, setIgnoredGapNames] = useState<ReadonlySet<string>>(new Set());
  const toggleIgnoredGap = useCallback((item: QueueItem, ignored: boolean) => {
    setIgnoredGapNames((prev) => {
      const next = new Set(prev);
      const key = normalizeQueueName(item.name);
      if (ignored) next.add(key);
      else next.delete(key);
      return next;
    });
  }, []);

  const openGapBatches = useMemo(() => {
    // Raw ratings, not displayRatings: that memo is declared further down, and
    // collectUnaddressedGaps filters by the same addressed set anyway.
    const batches = collectUnaddressedGaps(result?.ratings, addressedGaps, addressedGapActions);
    if (ignoredGapNames.size === 0) return batches;
    return batches
      .map((b) => ({ ...b, gaps: b.gaps.filter((g) => !ignoredGapNames.has(normalizeQueueName(g))) }))
      .filter((b) => b.gaps.length > 0);
  }, [result?.ratings, addressedGaps, addressedGapActions, ignoredGapNames]);
  const openGapCount = countGaps(openGapBatches);

  /**
   * Fix everything in one pass.
   *
   * Processes gaps one at a time in queue priority order. This is deliberately
   * sequential: the active row is unambiguous and each rewrite lands before
   * the next request starts. Overall match % stays frozen until Re-check.
   */
  const fixEverything = useCallback(async (
    selectedNames?: ReadonlySet<string>,
    /** The selected rows, so each request can say what kind of row it is. */
    selectedRows?: readonly QueueItem[],
  ) => {
    const rowByName = new Map(
      (selectedRows ?? []).map((row) => [normalizeQueueName(row.name), row] as const),
    );
    // Plan one run per SELECTED name, not per rater-known name.
    //
    // This used to filter the selection down to `openGapBatches`, which is
    // built from the rater's missing lists. The queue is wider than that now —
    // it also carries the deterministic scorer's unmatched requirements — so
    // every scorer row was dropped without a request and then reported back as
    // "couldn't be written from your real experience". The pass blamed the
    // résumé for rows it never tried.
    const plan = selectedNames?.size
      ? planQueueRuns([...selectedNames], openGapBatches)
      : { runs: openGapBatches.flatMap((b) => b.gaps.map((g) => ({ ...b, gaps: [g] }))), uncoverable: [] };
    const targetRuns = plan.runs;
    const targetGapCount = targetRuns.length;
    // Credentials can never be closed by a rewrite; say so up front rather than
    // spending a call and letting the empty result read as a verdict on the
    // user's experience.
    setFixAllAttempted(
      new Set(targetRuns.map((r) => normalizeQueueName(r.gaps[0] ?? ""))),
    );
    if (!jd.trim() || targetRuns.length === 0 || fixAllBusy) return;
    const prof = effectiveCandidateProfile.trim();
    if (!tailorStructuredResume && !prof) {
      setGapFixError("Fix everything needs résumé text. Upload a PDF or paste your profile, then try again.");
      return;
    }
    if (tailoringMode === null) { setShowTailoringModal(true); return; }
    // On /tailor-2 the queue IS the review surface: results land as waves the
    // user can undo per row, so the "Show suggestions first" detour into the
    // (hidden there) gap-fix panel never applies.
    const autoApply = queueUi || fixAllAutoApply;

    setFixAllBusy(true);
    setGapFixError(null);
    setGapFixPanel(null);
    setFixAllPendingGaps(targetRuns[0]?.gaps ?? []);
    try {
      const structured = tailorStructuredResume
        ? applyFieldOverridesToStructured(
            patchStructuredWithOverrides(tailorStructuredResume, tailorBulletAnalysis, tailorLineOverrides),
            tailorFieldOverrides,
          )
        : null;

      let appliedTotal = 0;
      const panelAll: GapFixSuggestion[] = [];
      // Tech the applied rewrites named that the résumé did not evidence;
      // filed in Skills once the pass is done so the section agrees with the
      // bullets that now carry those names.
      const introducedTools: string[] = [];
      // Bullets already rewritten in THIS pass. Every run is sent the same
      // pristine résumé, so runs independently pick the same flexible line and
      // each returns a rewrite of it; the apply path fuzzy-matches `original`,
      // so the second one no longer matches and gets appended instead of
      // replacing. That is how a bullet ended up carrying three copies of its
      // own tail. One rewrite per line, per pass.
      let usedBullets: ReadonlySet<string> = new Set<string>();
      // The summary as this pass has left it: two rows that each earn a
      // summary sentence must not write over one another.
      let summaryNow = String(structured?.summary ?? "");

      for (const [i, batch] of targetRuns.entries()) {
        setFixAllPendingGaps(batch.gaps);
        let named: GapFixSuggestion[] = [];
        let summaryLine: GapFixSuggestion | null = null;
        const row = rowByName.get(normalizeQueueName(batch.gaps[0] ?? ""));
        try {
          const resp = await apiFetch("/api/suggest-gap-fix", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              tailoring_mode: resolveTailoringMode(tailoringMode),
              gap_name: batchGapName(batch),
              ...(row ? { gap_kind: row.kind } : {}),
              ...(row?.reqType ? { gap_type: row.reqType } : {}),
              gap_notes: batchGapNotes(batch, tailoringMode),
              job_description: jd.trim(),
              ...(structured ? { structured_resume: structured } : {}),
              ...(prof ? { candidate_profile: prof } : {}),
            }),
          });
          if (resp.ok) {
            const data = await resp.json() as { suggestions?: unknown[] };
            const all = (Array.isArray(data.suggestions) ? data.suggestions : []) as GapFixSuggestion[];
            // The employer's field on a résumé from another one: the server
            // leads with a sentence for the summary. An automatic pass takes
            // that and leaves the bullets alone; the bullet versions stay a
            // choice for the row's own card.
            summaryLine = splitSummarySuggestion(all).summary;
            const list = attachAggressiveRoleTitle(
              summaryLine && autoApply ? [] : splitSummarySuggestion(all).bullets,
              structured?.experience ?? tailorStructuredResume?.experience ?? [],
              result?.ratings?.job_title?.jd_title ?? "",
              tailoringMode,
            );
            // Namespace ids per batch: the API numbers them from 1 each call.
            const fresh = keepFirstRewritePerBullet(
              list.filter((s) => suggestionIsUsable(s)),
              usedBullets,
            );
            usedBullets = fresh.used;
            named = (fresh.kept as GapFixSuggestion[]).map((s) => ({ ...s, id: `b${i}_${s.id}` }));
          }
        } catch { /* a failed batch behaves like an empty one */ }

        if (autoApply && summaryLine) {
          const sentence = (summaryLine.added ?? "").trim()
            || addedSummarySentence(summaryLine.original, summaryLine.suggested);
          const next = appendSummarySentence(summaryNow, sentence);
          if (applySummarySentence({ name: batchGapName(batch) }, { original: summaryNow, added: sentence }, next)) {
            summaryNow = next;
            appliedTotal += 1;
          }
          setFixAllPendingGaps((prev) => prev.filter((g) => !batch.gaps.includes(g)));
        } else if (autoApply) {
          if (named.length > 0) {
            appliedTotal += named.length;
            for (const s of named) {
              introducedTools.push(...collectAppliedTools({
                applied: s.suggested,
                unverified: s.unverified_terms,
              }));
            }
            await applyGapFixesRef.current(
              named.map((s) => ({
                id: s.id, section: s.section, original: s.original,
                suggested: s.suggested, reason: s.reason, priority: s.priority,
                employer: s.employer,
                suggested_role: s.suggested_role,
                original_role: s.original_role,
              })),
              batchGapName(batch),
              { gapType: batch.type },
            );
            await new Promise((resolve) => setTimeout(resolve, 30));
          }
          setFixAllPendingGaps((prev) => prev.filter((g) => !batch.gaps.includes(g)));
        } else {
          panelAll.push(...named);
          setFixAllPendingGaps((prev) => prev.filter((g) => !batch.gaps.includes(g)));
        }
      }

      if (autoApply) {
        if (introducedTools.length > 0) fileToolsInSkills(introducedTools);
        // Not a verdict on the candidate. Each remaining row now carries its
        // own "Tell us about it", so the banner only has to say where to look.
        if (appliedTotal === 0) {
          setGapFixError("We couldn't write these from your résumé alone. Each row below asks for the one detail it needs.");
        }
        return;
      }

      if (panelAll.length === 0) {
        setGapFixError("We couldn't write these from your résumé alone. Open a row and tell us what you did; that's enough to write from.");
        return;
      }
      setGapFixPanel({
        gapName: targetRuns.map((b) => batchGapName(b)).join(", "),
        gapNotes: `${panelAll.length} rewrite${panelAll.length === 1 ? "" : "s"} across ${targetGapCount} gaps.`,
        suggestions: panelAll,
        gapType: "qualification",
      });
      setResultsActiveTab("gapfix");
    } catch {
      setGapFixError("Could not generate fixes. Please try again.");
    } finally {
      setFixAllBusy(false);
      setFixAllPendingGaps([]);
    }
  }, [applySummarySentence, jd, openGapBatches, fixAllBusy, fixAllAutoApply, queueUi, effectiveCandidateProfile,
      tailorStructuredResume, tailorBulletAnalysis, tailorLineOverrides, tailorFieldOverrides, tailoringMode,
      fileToolsInSkills, result?.ratings?.job_title?.jd_title]);

  /** One batched rewrite pass for several contextual gaps, instead of one call each. */
  const fixKeywordsBatched = useCallback((keywords: string[]) => {
    const list = keywords.filter(Boolean);
    if (list.length === 0) return;
    if (list.length === 1) {
      void handleFixGap({
        name: list[0],
        notes: `This keyword is missing from the resume. Rewrite one of the most relevant existing bullets to naturally incorporate "${list[0]}" without fabricating experience.`,
        type: "keyword",
      });
      return;
    }
    // The gap panel is keyed by a single label, so the batch is named for the
    // set and the whole list goes into the notes. The backend prompt already
    // knows how to weave several requirements into one rewrite.
    void handleFixGap({
      name: list.join(", "),
      notes:
        `These keywords are all missing from the resume: ${list.join(", ")}. `
        + "Rewrite the most relevant existing bullets to cover as many of them as can be "
        + "supported honestly, preferring one rewrite that carries several over several "
        + "separate rewrites. Never fabricate experience to fit a keyword.",
      type: "keyword",
    });
  }, [handleFixGap]);

  const ratings = result?.ratings;
  const displayRatings = useMemo(() => {
    if (!ratings) return ratings;
    return applyAddressedGapsToRatings(ratings, addressedGaps, addressedGapActions);
  }, [ratings, addressedGaps, addressedGapActions]);
  const experienceRoles = useMemo(
    () =>
      (tailorStructuredResume?.experience ?? []).map((e, i) => ({
        index: i,
        role: effectiveExperienceRole(e, i, tailorFieldOverrides),
        company: (e.company ?? "").trim(),
      })),
    [tailorStructuredResume, tailorFieldOverrides],
  );
  const score   = displayRatings?.match_score ?? ratings?.match_score ?? 0;

  /** Phase 2 — Parse candidateProfile into typed lines for the bullet editor. */
  const parsedProfileLines = useMemo(() => {
    if (!candidateProfile) return [];
    const SECTION_RE = /^(?:[A-Z][A-Z &/\-]{2,}|(?:experience|education|skills|projects|summary|work|professional|employment|certifications|awards|publications|volunteer|languages|interests)\s*:?\s*)$/i;
    const BULLET_RE  = /^[-•·*▪▸→>]\s|^\d+\.\s/;
    return candidateProfile.split("\n").map((text, idx) => {
      const t = text.trim();
      const isHeader = t.length > 0 && t.length < 80 && SECTION_RE.test(t);
      const isBullet = t.length > 0 && BULLET_RE.test(t);
      return { idx, text, isHeader, isBullet };
    });
  }, [candidateProfile]);

  /** Phase 2 — Rebuild profile from original lines + edits, update state, trigger generate. */
  const saveBulletEdits = useCallback(() => {
    if (bulletEdits.size === 0) { setBulletEditorOpen(false); return; }
    const lines = (candidateProfile ?? "").split("\n");
    bulletEdits.forEach((newText, idx) => { if (idx < lines.length) lines[idx] = newText; });
    const newProfile = lines.join("\n");
    setCandidateProfile(newProfile);
    setBulletEdits(new Map());
    setBulletEditorOpen(false);
    if (jd.trim()) void rescoreTailorRatings(newProfile);
  }, [candidateProfile, bulletEdits, jd, rescoreTailorRatings]);

  // Download filename should ALWAYS be built from the user's actual data
  // (candidate name + company + role) — not from result.folder, which is the
  // backend's template-named storage folder (e.g. "Harshibar_Template1_structured_xxx").
  /**
   * Apply accepted suggestions to the HTML preview (Chromium export path — no LaTeX).
   */
  const applySelectedSuggestions = useCallback(async () => {
    const acceptedList = suggestions
      .filter((s) => acceptedIds.has(s.id))
      .map((s) => ({
        id: s.id,
        section: s.section,
        original: s.original,
        suggested: s.suggested,
        reason: s.reason,
        category: s.category ?? "strengthen_impact",
      }));

    if (acceptedList.length === 0) {
      setError("No suggestions selected — tick at least one checkbox in the Fixes tab to apply changes.");
      return;
    }

    setApplyBusy(true);
    setApplyFeedback(null);
    setError(null);
    try {
      let bullets = tailorBulletAnalysis;
      const nextOverrides = { ...tailorLineOverrides };
      let applied = 0;
      let failed = 0;
      const appliedIndices = new Set<number>();

      for (const s of acceptedList) {
        if (!s.original?.trim() || !s.suggested?.trim()) {
          failed += 1;
          continue;
        }
        const profileForMatch = synthesizeProfileWithBulletOverrides(
          candidateProfile ?? "",
          bullets,
          nextOverrides,
        );
        const resolved = resolveBulletIndexForGapFix(
          s.original,
          s.suggested,
          bullets,
          profileForMatch,
        );
        bullets = resolved.bullets;
        if (resolved.index < 0) {
          failed += 1;
          continue;
        }
        nextOverrides[resolved.index] = s.suggested.trim();
        appliedIndices.add(resolved.index);
        applied += 1;
      }

      setTailorBulletAnalysis(bullets);
      setTailorLineOverrides(nextOverrides);
      if (appliedIndices.size > 0) {
        setTailorAppliedBulletIndices(appliedIndices);
        setAppliedPillPairs((prev) => {
          const next = [...prev];
          for (const s of acceptedList) {
            const applied = s.suggested.trim();
            const orig = s.original.trim();
            if (!applied || !orig) continue;
            const existing = next.findIndex((p) =>
              resumeLineMatchesSuggestionOriginal(applied, p.applied)
              || resumeLineMatchesSuggestionOriginal(orig, p.original),
            );
            if (existing >= 0) next[existing] = { original: orig, applied };
            else next.push({ original: orig, applied });
          }
          return next;
        });
        window.setTimeout(() => setTailorAppliedBulletIndices(new Set()), 3000);
      }

      setApplyFeedback({ patchesApplied: applied, patchesFailed: failed, rescoring: true });

      if (jd.trim()) {
        try {
          // An override whose INDEX resolved but whose line is no longer in the
          // text used to be APPENDED as a brand-new bullet at the end of the
          // résumé — silently, and still counted as applied. It is reported now
          // instead: only this batch's own overrides move the counters, since
          // `nextOverrides` also carries earlier ones the user was already told
          // about.
          const { text: updatedProfile, unplaced } = applyBulletOverrides(
            candidateProfile ?? "",
            bullets,
            nextOverrides,
          );
          const lost = unplaced.filter((u) => appliedIndices.has(u.index)).length;
          if (lost > 0) {
            setApplyFeedback((prev) =>
              prev
                ? {
                    ...prev,
                    patchesApplied: Math.max(0, prev.patchesApplied - lost),
                    patchesFailed: prev.patchesFailed + lost,
                  }
                : prev,
            );
          }
          await rescoreTailorRatings(updatedProfile);
        } catch { /* rescore is best-effort */ }
      }
      setApplyFeedback((prev) => prev ? { ...prev, rescoring: false } : null);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(toUserFriendlyErrorMessage(msg));
      setApplyFeedback(null);
    } finally {
      setApplyBusy(false);
    }
  }, [suggestions, acceptedIds, candidateProfile, tailorBulletAnalysis, tailorLineOverrides, jd,
      rescoreTailorRatings]);

  const selectedTemplateLabel = useMemo(() => {
    return distinctStyleTemplates().find((t) => t.referenceFolder === styleReferenceFolder)?.label ?? "Template";
  }, [styleReferenceFolder]);

  const customizePaperFont =
    previewFontSize === "small" ? 9.85 : previewFontSize === "large" ? 11.2 : 10.5;
  const customizePaperLH =
    previewSpacing === "compact" ? 1.42 : previewSpacing === "spacious" ? 1.72 : 1.55;
  const customizePaperPadY =
    previewSpacing === "compact" ? 22 : previewSpacing === "spacious" ? 36 : 28;

  const showBuilderInputs =
    !result && !generating && !analyzing && !suggestLoading;
  const tailorPreResult = !result && !studioHandoff;
  /** Live research streaming removed. */
  const showSuggestResearchPanel = false;
  const showGenerateWebResearchPanel =
    !studioHandoff &&
    !reusingSuggestWebForPdf &&
    (generating || hasWebResearch);
  const showReusedSuggestResearchOnResults =
    !studioHandoff &&
    result &&
    reusingSuggestWebForPdf &&
    hasSuggestResearch &&
    !generating;
  const tailorResultsBuilding = !studioHandoff && Boolean(result) && generating;
  /** Pin loaders at top of the page — form CTAs sit at the bottom and scroll-to-top hid them. */
  const showSuggestLoaderAtTop = !studioHandoff && (suggestLoading || analyzing);
  /** Show full generate loader at top for all generation paths that have no PDF yet. */
  const showGenerateLoaderAtTop = generating && !result?.pdfUrl;

  useLayoutEffect(() => {
    if (showSuggestLoaderAtTop) scrollBuilderToTop("auto");
  }, [showSuggestLoaderAtTop, scrollBuilderToTop]);

  useLayoutEffect(() => {
    if (showGenerateLoaderAtTop) scrollBuilderToTop("auto");
  }, [showGenerateLoaderAtTop, scrollBuilderToTop]);

  useLayoutEffect(() => {
    if (generating && result && !studioHandoff) scrollBuilderToTop("smooth");
  }, [generating, result, studioHandoff, scrollBuilderToTop]);

  return (
    <div
      className="rb-root"
      style={{
        flex: 1,
        minHeight: 0,
        display: "flex",
        flexDirection: "column",
        background: result && studioHandoff ? "#f8fafc" : "var(--bg)",
        overflow: "hidden",
      }}
    >
      {feedbackToast ? (() => {
        const meta = feedbackToastMeta(feedbackToast);
        return (
          <FeedbackToastCard
            title={meta.title}
            description={feedbackToast}
            variant={meta.variant}
            onDismiss={() => setFeedbackToast(null)}
          />
        );
      })() : null}

      {scanMeta && (
        <ScanFeedbackToast
          meta={scanMeta}
          onDismiss={clearScanMeta}
        />
      )}

      <TailorSaveToast
        toast={saveStatus.toast}
        company={company}
        role={role}
        onDismiss={saveStatus.dismissToast}
        onRetry={retryTailorSave}
      />

      <TailoringModeModal
        open={showTailoringModal}
        initialMode={resolveTailoringMode(tailoringMode)}
        onSave={commitTailoringMode}
        onCancel={() => {
          // "Not now" = keep the default for this run and stop asking this
          // session; the setting stays changeable from the header/settings.
          setShowTailoringModal(false);
          if (pendingAnalyzeAfterModeRef.current) {
            pendingAnalyzeAfterModeRef.current = false;
            setTailoringMode(DEFAULT_TAILORING_MODE);
            setTimeout(() => handleAnalyzeRef.current?.(), 0);
          }
        }}
      />

      {/* ── Main — landmark + busy state for assistive tech (WCAG 4.1.3) */}
      <main
        ref={builderMainScrollRef}
        id="resume-builder-main"
        aria-busy={generating || suggestLoading}
        style={{ flex: 1, minHeight: 0, overflowY: generating || suggestLoading ? "hidden" : "auto", display: "flex", flexDirection: "column", position: "relative" }}
      >
        {/* ── Full-page blur overlay + loading card while generating / suggesting ── */}
        {generating && <GenerateOverlay mode="generate" />}
        {suggestLoading && !generating && <GenerateOverlay mode="suggest" />}

        {/* Page content */}
        <div
          className="rb-page"
          style={{
            padding: result
              ? "0"
              : tailorPreResult
                ? "0"
                : "clamp(20px, 4vw, 44px) clamp(16px, 4vw, 48px) max(72px, 12vh)",
            maxWidth:
              result && studioHandoff
                ? "min(1440px, 98vw)"
                : result || tailorPreResult
                  ? "100%"
                  : studioHandoff
                    ? 920
                    : 820,
            margin: result || tailorPreResult ? 0 : "0 auto",
            width: "100%",
            boxSizing: "border-box",
            display: result || tailorPreResult ? "flex" : undefined,
            flexDirection: result || tailorPreResult ? "column" as const : undefined,
            flex: result || tailorPreResult ? 1 : undefined,
            minHeight: result || tailorPreResult ? 0 : undefined,
          }}
        >
          <style>{`
            .rb-page button:focus-visible,
            .rb-page a:focus-visible {
              outline: 2px solid var(--accent);
              outline-offset: 2px;
            }
            .rb-page button:focus:not(:focus-visible) {
              outline: none;
            }
            .rb-page input:not([type="checkbox"]),
            .rb-page textarea {
              min-height: 44px;
              font-size: 16px;
            }
            .rb-page textarea[data-rb-jd="1"] {
              min-height: 140px;
            }
            @media (min-width: 768px) {
              .rb-page input:not([type="checkbox"]),
              .rb-page textarea {
                font-size: 14px;
              }
            }
            .rb-page input[type="checkbox"] {
              width: 18px;
              height: 18px;
              min-width: 18px;
              min-height: 18px;
              flex-shrink: 0;
              margin: 0;
              accent-color: var(--accent);
              cursor: pointer;
              align-self: flex-start;
              margin-top: 2px;
            }
            @media (prefers-reduced-motion: reduce) {
              .rb-page .fade-in,
              .rb-page .fade-in-up,
              .rb-page [class^="stagger-"] {
                animation: none !important;
                transition-duration: 0.01ms !important;
              }
            }
            .rb-page {
              touch-action: manipulation;
            }
          `}</style>

          {/* Loaders are shown via GenerateOverlay (fixed full-screen blur card) — no duplicate step lists */}

          {tailorPreResult && (
              <style>{`
                .rb-tailor-shell {
                  display: flex;
                  flex: 1 1 0%;
                  min-height: 0;
                  width: 100%;
                  align-items: stretch;
                  overflow: hidden;
                  background: var(--bg);
                }
                .rb-tailor-sidebar {
                  width: min(320px, 40vw);
                  flex-shrink: 0;
                  border-right: 1px solid var(--border);
                  overflow: hidden;
                  display: flex;
                  flex-direction: column;
                  background: var(--surface);
                  padding: 20px 14px;
                  box-sizing: border-box;
                  align-self: stretch;
                  min-height: 0;
                  transition: width 0.28s cubic-bezier(0.4, 0, 0.2, 1),
                              opacity 0.22s,
                              padding 0.28s,
                              border-color 0.28s;
                }
                .rb-tailor-shell.rb-tailor-sidebar-hidden .rb-tailor-sidebar {
                  width: 0;
                  padding-left: 0;
                  padding-right: 0;
                  opacity: 0;
                  overflow: hidden;
                  border-right-color: transparent;
                  pointer-events: none;
                }
                .rb-tailor-sidebar-inner {
                  flex: 1;
                  min-height: 0;
                  display: flex;
                  flex-direction: column;
                }
                .rb-tailor-sidebar-pinned {
                  flex-shrink: 0;
                  padding-bottom: 12px;
                  margin-bottom: 4px;
                  border-bottom: 1px solid var(--border);
                }
                .rb-tailor-sidebar-scroll {
                  flex: 1;
                  min-height: 0;
                  overflow-y: auto;
                  -webkit-overflow-scrolling: touch;
                  padding-top: 4px;
                }
                .rb-tailor-main {
                  flex: 1 1 0%;
                  min-width: 0;
                  min-height: 0;
                  overflow-y: auto;
                  padding: clamp(20px, 4vw, 44px) clamp(16px, 4vw, 48px) max(72px, 12vh);
                  max-width: 820px;
                  margin: 0 auto;
                  width: 100%;
                  box-sizing: border-box;
                }
                .rb-tailor-recent-mobile { display: none; }
                @media (max-width: 767px) {
                  .rb-tailor-sidebar { display: none !important; }
                  .rb-tailor-recent-mobile { display: block; margin-bottom: 14px; }
                  .rb-tailor-main {
                    padding: 16px 14px 60px;
                    max-width: 100%;
                  }
                }
              `}</style>
          )}
          <div
            className={tailorPreResult ? `rb-tailor-shell${tailorSidebarVisible ? "" : " rb-tailor-sidebar-hidden"}` : undefined}
            style={tailorPreResult ? undefined : { display: "contents" }}
          >
            {tailorPreResult ? (
                <aside className="rb-tailor-sidebar" style={{ position: "relative" }}>
                  <div className="rb-tailor-sidebar-inner">
                    <div className="rb-tailor-sidebar-pinned">
                      <div style={{ fontSize: 10, fontWeight: 700, color: "var(--amber)", textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 6 }}>
                        History
                      </div>
                      <div style={{ fontSize: 11, color: "var(--dim)", lineHeight: 1.45 }}>
                        Past tailor jobs. Company, role, and the job description open here.
                      </div>
                    </div>
                    <div className="rb-tailor-sidebar-scroll">
                      <TailorRecentJobs
                        currentFolder={activeTailorFolder}
                        onOpen={openHistoryJob}
                        showHeader={false}
                        showWhenEmpty
                        embedded
                      />
                      {analyzing && (
                        <div style={{ marginTop: 16, paddingTop: 14, borderTop: "1px solid var(--border)", display: "flex", alignItems: "center", gap: 8 }}>
                          <Spinner size={14} />
                          <span style={{ fontSize: 12, fontWeight: 700, color: "var(--muted)" }}>
                            Analysing match…
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="rb-tailor-sidebar-hide"
                    onClick={() => setTailorSidebarVisible(false)}
                    title="Hide history for more space"
                    style={{
                      position: "absolute",
                      top: 16,
                      right: 10,
                      width: 24,
                      height: 24,
                      borderRadius: 6,
                      border: "none",
                      background: "var(--surface2)",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "var(--dim)",
                    }}
                  >
                    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
                      <path d="M8 2L4 6l4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                  </button>
                </aside>
            ) : null}
            {tailorPreResult && !tailorSidebarVisible ? (
              <button
                type="button"
                onClick={() => setTailorSidebarVisible(true)}
                title="Show history"
                aria-label="Show tailor history"
                style={{
                  position: "absolute",
                  left: 10,
                  top: 18,
                  zIndex: 5,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "7px 10px",
                  borderRadius: 8,
                  border: "1px solid var(--border)",
                  background: "var(--surface)",
                  color: "var(--text)",
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                  fontFamily: "inherit",
                  boxShadow: "0 2px 8px rgba(0,0,0,0.06)",
                }}
              >
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
                  <path d="M4 2l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                History
              </button>
            ) : null}
            <div
              className={tailorPreResult ? "rb-tailor-main" : undefined}
              style={tailorPreResult ? undefined : { display: "contents" }}
            >

          {tailorJobsReady && !studioHandoff && (
            <TailorJobTabs
              onFocus={focusJob}
              onAdd={openBlankJob}
              onClose={closeJob}
              profileTitle={(tailorHeadlineOverride.trim() || structuredUpload?.structured.headline || "").trim()}
            />
          )}

          {/* ── Analyze loader ── */}
          {analyzing && !studioHandoff && (
            <div style={{ marginBottom: 24, paddingTop: 8 }}>
              <TailorAnalyzingLoader />
            </div>
          )}

          {/* ── Hero (pre-generation) ── */}
          {showBuilderInputs && !showSuggestLoaderAtTop && (
            <>
              {studioHandoff ? (
                <div
                  style={{
                    marginBottom: 22,
                    padding: "14px 18px",
                    borderRadius: 12,
                    border: "1px solid var(--border)",
                    background: "var(--surface2)",
                  }}
                >
                  <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text)", marginBottom: 6, letterSpacing: -0.2 }}>
                    Template &amp; PDF — layout only
                  </div>
                  <p style={{ margin: 0, fontSize: 13, color: "var(--muted)", lineHeight: 1.55 }}>
                    Choose the <strong style={{ color: "var(--text)" }}>output layout</strong> (LaTeX style: sections, typography, spacing on the server).
                    This path is <strong style={{ color: "var(--text)" }}>not</strong> for job-description tailoring — no JD analysis here.
                    Upload or confirm your content, then compile. For fonts/header fine-tuning beyond these presets, use the gallery editor, then return here.
                  </p>
                </div>
              ) : null}
            </>
          )}

          {/* ── Inputs (hidden once results are shown, or while reviewing suggestions) ── */}
          {showBuilderInputs && (<>

          {studioHandoff && hasMultipleStyleTemplates() && (
          <>
          {/* ── Template studio: output layout (LaTeX on server) ── */}
          <StepCard
            step={1}
            title="Output layout"
            subtitle="Sections, typography, and spacing for your PDF (pdflatex). Layout only, not job-description tailoring."
          >
            <ResumeStyleTemplateGrid
              styleReferenceFolder={styleReferenceFolder}
              setStyleReferenceFolder={setStyleReferenceFolder}
            />
          </StepCard>
          </>
          )}

          {/* ── Your résumé (tailor + template studio) ── */}
          <StepCard step={studioHandoff ? 2 : 1} title="Your resume" subtitle="Upload your current résumé as PDF or Word (.doc/.docx)">
            <input
              ref={fileInputRef} type="file" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              style={{ display: "none" }}
              onChange={e => { const f = e.target.files?.[0]; if (f) handlePdfUpload(f); e.target.value = ""; }}
            />

            {candidateProfile ? (
              <>
                <div
                  onDragOver={e => e.preventDefault()}
                  onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) handlePdfUpload(f); }}
                  title="Drop a new resume to replace"
                  style={{
                    display: "flex", alignItems: "center", gap: 12,
                    padding: "14px 16px",
                    background: "var(--green-bg)", border: "1px solid rgba(52,211,153,0.2)",
                    borderRadius: 10,
                  }}>
                  <div style={{
                    width: 34, height: 34, borderRadius: 8,
                    background: "rgba(52,211,153,0.15)",
                    display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
                  }}>
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                      <path d="M3 2h7l3 3v9H3V2z" stroke="var(--green)" strokeWidth="1.3" strokeLinejoin="round"/>
                      <path d="M10 2v3h3" stroke="var(--green)" strokeWidth="1.3" strokeLinejoin="round"/>
                      <path d="M5.5 8.5l1.5 1.5 3-3" stroke="var(--green)" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 500, color: "var(--text)", letterSpacing: -0.2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {uploadedFileName}
                    </div>
                    <div style={{ fontSize: 11, color: "var(--green)", marginTop: 2 }}>Ready to use</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (sourcePdfBlobUrlRef.current) {
                        URL.revokeObjectURL(sourcePdfBlobUrlRef.current);
                        sourcePdfBlobUrlRef.current = null;
                      }
                      setSourcePdfBlobUrl(null);
                      setUploadedPdfDataUrl(null);
                      adoptBaseResume({ candidateProfile: null, structuredUpload: baseResume.structuredUpload });
                      setUploadedFileName(null);
                      lastResumeExtractRef.current = "";
                      setProfileSyncUpsell(null);
                    }}
                    style={{
                      background: "none", border: "none", color: "var(--dim)",
                      cursor: "pointer", fontSize: 18, lineHeight: 1, padding: "2px 4px",
                    }}
                    title="Remove"
                  >×</button>
                </div>

                {profileSyncUpsell && profileSyncUpsell.hintedCount > 0 && !studioHandoff && (
                  <div
                    style={{
                      marginTop: 14,
                      padding: "18px 20px 16px",
                      borderRadius: "var(--radius-xl)",
                      ...accentCardBorder("var(--accent)"),
                      background: "var(--surface)",
                      boxShadow: "var(--shadow-card)",
                      display: "flex",
                      flexDirection: "column",
                      gap: 12,
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text)", letterSpacing: -0.25, lineHeight: 1.35, flex: 1, minWidth: 0 }}>
                        Keep Profile in sync?
                      </div>
                      <InfoTip label="How profile sync works">
                        We scan the extracted text for obvious contact signals (email, phone, LinkedIn,
                        links, name, headline, light education cues). Only{" "}
                        <strong style={{ color: "var(--text)" }}>empty</strong> fields in your saved
                        Profile are filled — nothing is overwritten without you reviewing on the
                        Profile page. Everything stays on this device until we add cloud sync.
                      </InfoTip>
                    </div>
                    <p style={{ margin: 0, fontSize: 13, color: "var(--muted)", lineHeight: 1.55, letterSpacing: -0.1 }}>
                      Fill empty Profile fields from this resume — nothing gets overwritten.
                    </p>
                    {profileSyncUpsell.autoFilled && profileSyncUpsell.filledLabels.length > 0 ? (
                      <p style={{ margin: 0, fontSize: 12, color: "var(--green)", fontWeight: 600, lineHeight: 1.5 }}>
                        Auto-updated Profile ({profileSyncUpsell.filledLabels.join(", ")}) — open Profile to verify.
                      </p>
                    ) : profileSyncUpsell.autoFilled ? (
                      <p style={{ margin: 0, fontSize: 12, color: "var(--muted)", lineHeight: 1.5 }}>
                        Auto-fill is on, but your Profile already had those values — nothing changed.
                      </p>
                    ) : null}

                    <div
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 12,
                        padding: "12px 0 2px",
                        borderTop: "1px solid var(--border)",
                      }}
                    >
                      <input
                        id={profileAutofillCheckboxId}
                        type="checkbox"
                        checked={profileAutofillUpload}
                        onChange={e => {
                          const v = e.target.checked;
                          setProfileAutofillUpload(v);
                          setProfileAutofillFromUpload(v);
                        }}
                      />
                      <label
                        htmlFor={profileAutofillCheckboxId}
                        style={{
                          flex: 1,
                          minWidth: 0,
                          fontSize: 13,
                          color: "var(--text)",
                          cursor: "pointer",
                          lineHeight: 1.5,
                          letterSpacing: -0.15,
                          paddingTop: 1,
                        }}
                      >
                        Auto-merge future uploads into my Profile (this device only).
                      </label>
                    </div>

                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 12,
                        paddingTop: 4,
                      }}
                    >
                      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
                        <button
                          type="button"
                          onClick={mergeProfileFromLastExtract}
                          style={{
                            fontSize: 13,
                            fontWeight: 600,
                            padding: "10px 18px",
                            minHeight: 44,
                            borderRadius: "var(--radius)",
                            border: "none",
                            background: "var(--accent)",
                            color: "#fff",
                            cursor: "pointer",
                            fontFamily: "inherit",
                          }}
                        >
                          {profileSyncUpsell.autoFilled ? "Open Profile" : "Merge into Profile & review"}
                        </button>
                        <Link
                          href="/?view=manual-form"
                          style={{
                            fontSize: 13,
                            fontWeight: 600,
                            color: "var(--accent)",
                            textDecoration: "none",
                            padding: "10px 4px",
                            minHeight: 44,
                            display: "inline-flex",
                            alignItems: "center",
                          }}
                        >
                          Step-by-step instead →
                        </Link>
                      </div>
                      <button
                        type="button"
                        onClick={() => setProfileSyncUpsell(null)}
                        style={{
                          fontSize: 13,
                          fontWeight: 600,
                          padding: "10px 16px",
                          minHeight: 44,
                          borderRadius: "var(--radius)",
                          border: "1px solid var(--border)",
                          background: "var(--surface2)",
                          color: "var(--muted)",
                          cursor: "pointer",
                          fontFamily: "inherit",
                        }}
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div
                onClick={() => !uploadingPdf && fileInputRef.current?.click()}
                onDragOver={e => e.preventDefault()}
                onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) handlePdfUpload(f); }}
                style={{
                  border: uploadingPdf ? "1.5px solid color-mix(in srgb, var(--accent) 35%, transparent)" : "1.5px dashed var(--border-h)",
                  borderRadius: 12,
                  padding: uploadingPdf ? 0 : "28px 20px",
                  textAlign: uploadingPdf ? "left" : "center",
                  cursor: uploadingPdf ? "not-allowed" : "pointer",
                  transition: "border-color 0.15s, background 0.15s",
                  background: uploadingPdf ? "var(--surface)" : "var(--surface2)",
                  overflow: "hidden",
                }}
                onMouseEnter={e => { if (!uploadingPdf) { e.currentTarget.style.borderColor = "var(--accent)"; e.currentTarget.style.background = "var(--accent-bg)"; }}}
                onMouseLeave={e => { if (!uploadingPdf) { e.currentTarget.style.borderColor = "var(--border-h)"; e.currentTarget.style.background = "var(--surface2)"; }}}
              >
                {uploadingPdf ? (
                  <BuilderUploadExtractLoader stepsDone={uploadLoaderStep} />
                ) : (
                  <>
                    <div style={{
                      width: 40, height: 40, borderRadius: 10,
                      background: "var(--surface3)", margin: "0 auto 12px",
                      display: "flex", alignItems: "center", justifyContent: "center",
                    }}>
                      <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
                        <path d="M9 3v9M6 9l3 3 3-3" stroke="var(--dim)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
                        <path d="M3 14h12" stroke="var(--dim)" strokeWidth="1.4" strokeLinecap="round"/>
                      </svg>
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 500, color: "var(--text)", marginBottom: 4, letterSpacing: -0.2 }}>
                      Drop your resume PDF here
                    </div>
                    <div style={{ fontSize: 12, color: "var(--dim)" }}>or click to browse</div>
                  </>
                )}
              </div>
            )}

            {(uploadError || uploadTypeError) && (
              <ApiErrorBanner
                error={uploadTypeError || uploadError}
                onDismiss={() => { setUploadTypeError(null); clearUploadError(); }}
                style={{ marginTop: 8, marginBottom: 0 }}
              />
            )}

            {!candidateProfile && !studioHandoff && (
              <TailorResumeHistoryPicker
                onPick={(pick) => {
                  const text = (pick.extractedText || "").trim();
                  setUploadedFileName(pick.fileName);
                  setResumeHeaderLines(pick.resumeHeader);
                  // lastResumeExtractRef syncs from candidateProfile via effect
                  adoptBaseResume({
                    candidateProfile: text || null,
                    structuredUpload: pick.structured
                      ? { profile: text, structured: pick.structured }
                      : null,
                  });
                  setSourcePdfBlobUrl(null);
                  setUploadedPdfDataUrl(null);
                  setProfileSyncUpsell(null);
                }}
              />
            )}

            {!candidateProfile && (
              <div style={{ marginTop: 8, fontSize: 11, color: "var(--dim)", letterSpacing: -0.1 }}>
                No resume? We&apos;ll use a default profile to generate a starting point.
              </div>
            )}

          </StepCard>

          {/* ── Target job (JD tailor flow only) ── */}
          {!studioHandoff && (
          <StepCard
            step={2}
            title="Target job"
            subtitle="Company, role, and job text"
          >
            <div className="rb-tailor-recent-mobile">
              <TailorRecentJobs
                currentFolder={activeTailorFolder}
                onOpen={openHistoryJob}
              />
            </div>
            <div className="rb-grid-2" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 12 }}>
              <Field label="Company">
                <input value={company} onChange={e => setCompany(e.target.value)} placeholder="e.g. Google" />
              </Field>
              <Field label="Role">
                <input value={role} onChange={e => setRole(e.target.value)} placeholder="e.g. Fullstack Engineer" />
              </Field>
            </div>
            {!result && (
              <Field label="Job description">
                <textarea
                  data-rb-jd="1"
                  value={jd}
                  onChange={e => setJd(e.target.value)}
                  placeholder="Paste the full job description here."
                  style={{ minHeight: 140, lineHeight: 1.55 }}
                />
              </Field>
            )}
          </StepCard>
          )}

          {/* Base resume indicator */}
          {baseFolder && (() => {
            const baseBanner = getBaseResumeBanner(baseFolder);
            if (!baseBanner) return null;
            return (
            <div style={{
              display: "flex", alignItems: "center", gap: 10,
              marginBottom: 12, padding: "10px 12px",
              background: "var(--surface2)", borderRadius: 10,
              fontSize: 12, letterSpacing: -0.2,
              border: "1px solid var(--border)",
            }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: "var(--dim)", marginBottom: 2 }}>
                  {baseBanner.heading}
                </div>
                <div style={{ color: "var(--text)", fontWeight: 600, lineHeight: 1.35 }}>
                  {baseBanner.detail}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBaseFolder(null)}
                aria-label="Clear base résumé"
                style={{
                  background: "none", border: "none", color: "var(--dim)", cursor: "pointer",
                  fontSize: 18, lineHeight: 1, minWidth: 44, minHeight: 44,
                  display: "inline-flex", alignItems: "center", justifyContent: "center",
                  borderRadius: 8, margin: "-8px -6px -8px 0",
                }}
                title="Use a fresh start (no prior version)"
              >×</button>
            </div>
            );
          })()}

          {/* Error banner */}
          {error && (
            <div
              role="alert"
              style={{
                marginBottom: 16, padding: "12px 16px",
                background: "var(--red-bg)", border: "1px solid rgba(248,113,113,0.2)",
                borderRadius: 10, color: "var(--red)", fontSize: 13, letterSpacing: -0.2,
              }}
            >
              {error}
            </div>
          )}

          {/* ── Primary CTA: template handoff = compile PDF only; tailor flow = suggestions first ── */}
          {studioHandoff ? (
            <>
              <button
                type="button"
                onClick={() => { void finalizeLayoutPdf("save"); }}
                disabled={generating || !(candidateProfile ?? "").trim()}
                style={{
                  width: "100%", padding: "14px 20px", marginBottom: 8, minHeight: 48,
                  background: generating || !(candidateProfile ?? "").trim() ? "var(--surface2)" : "var(--accent)",
                  color: generating || !(candidateProfile ?? "").trim() ? "var(--muted)" : "#fff",
                  border: "none", borderRadius: 12,
                  fontSize: 16, fontWeight: 600, fontFamily: "inherit",
                  cursor: generating || !(candidateProfile ?? "").trim() ? "not-allowed" : "pointer",
                  letterSpacing: -0.35, transition: "background 0.2s",
                  display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                }}
                onMouseEnter={e => {
                  if (!generating && (candidateProfile ?? "").trim()) {
                    e.currentTarget.style.background = "var(--accent-h)";
                  }
                }}
                onMouseLeave={e => {
                  if (!generating && (candidateProfile ?? "").trim()) {
                    e.currentTarget.style.background = "var(--accent)";
                  }
                }}
              >
                {generating ? (
                  <><Spinner size={16} />Generating your résumé PDF…</>
                ) : (
                  "Generate résumé PDF →"
                )}
              </button>
              <p style={{ textAlign: "center", fontSize: 11, color: "var(--dim)", marginBottom: 24, letterSpacing: -0.1 }}>
                Uses your template layout and extracted text only — no job posting or tailoring step.
              </p>
            </>
          ) : (
            <>
              {(analyzeError || suggestError) && (
                <div role="alert" style={{ marginBottom: 12, padding: "10px 14px", background: "var(--red-bg)", border: "1px solid rgba(248,113,113,0.2)", borderRadius: 10, color: "var(--red)", fontSize: 12 }}>
                  {analyzeError || suggestError}
                </div>
              )}
              <button
                type="button"
                onClick={() => { void handleAnalyze(); }}
                disabled={analyzing || generating || !(candidateProfile ?? "").trim() || !jd.trim()}
                aria-busy={analyzing}
                style={{
                  width: "100%", padding: "14px 20px", marginBottom: 8, minHeight: 48,
                  background: "var(--accent)", color: "#fff",
                  border: "none", borderRadius: 12,
                  fontSize: 16, fontWeight: 500, fontFamily: "inherit",
                  cursor: analyzing || generating ? "wait" : (!(candidateProfile ?? "").trim() || !jd.trim() ? "not-allowed" : "pointer"),
                  letterSpacing: -0.4, transition: "background 0.2s",
                  display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                  opacity: !(candidateProfile ?? "").trim() || !jd.trim() ? 0.5 : 1,
                  boxShadow: analyzing ? "0 0 0 3px color-mix(in srgb, var(--accent) 25%, transparent)" : "none",
                }}
                onMouseEnter={e => { if (!analyzing && !generating && (candidateProfile ?? "").trim() && jd.trim()) e.currentTarget.style.background = "var(--accent-h)"; }}
                onMouseLeave={e => { if (!analyzing && !generating) e.currentTarget.style.background = "var(--accent)"; }}
              >
                {analyzing ? (
                  <><SpinnerWhite size={16} />Analysing your résumé…</>
                ) : (
                  "Analyze fit →"
                )}
              </button>
              {!analyzing && !generating && (
                <p style={{ textAlign: "center", fontSize: 11, color: "var(--dim)", marginBottom: 12, letterSpacing: -0.1 }}>
                  See your match score, gaps, and keywords before generating a PDF.
                </p>
              )}
            </>
          )}

          </>)} {/* end !result && !generating inputs block */}

            </div>
          </div>

          {/* ── Web research for suggestions (streams in during Get suggestions) ── */}
          {showSuggestResearchPanel && (
            <BuilderWebResearchPanel
              queries={suggestResearchQueries}
              sources={suggestResearchSources}
              live={suggestLoading}
              badgeLabel={suggestLoading ? "Researching the web" : "Used before suggestions"}
              intro={
                suggestLoading ? (
                  <>Researching the role. Suggestions come next.</>
                ) : (
                  <>Used to build your suggestion cards.</>
                )
              }
            />
          )}

          {/* ── Streaming LaTeX preview (only before results card; avoids concatenated-looking UI above scores) ── */}
          {generating && !result && preview && (
            <div style={{ marginBottom: 28 }} className="fade-in">
              <div style={{ fontSize: 11, fontWeight: 600, color: "var(--dim)", letterSpacing: -0.1, marginBottom: 8, textTransform: "uppercase" }}>
                Live preview
              </div>
              <div style={{
                background: "var(--surface)", border: "1px solid var(--border)",
                borderRadius: 10, padding: "14px 16px",
                maxHeight: 200, overflow: "auto",
              }}>
                <pre style={{ fontSize: 11, lineHeight: 1.65, color: "var(--green)", margin: 0, whiteSpace: "pre-wrap", wordBreak: "break-all" }}>
                  {preview}
                </pre>
              </div>
            </div>
          )}

          {/* ── Results: template path = customize preview; tailor = match + export ── */}
          {result ? (
            studioHandoff ? (
              <TemplateCustomizePostResult
                generating={generating}
                statusMsg={statusMsg}
                router={router}
                setResult={setResult}
                setPreview={setPreview}
                result={result}
                atsLoading={atsLoading}
                atsResult={atsResult}
                atsError={atsError}
                runAtsCheck={runAtsCheck}
                acceptedCount={acceptedIds.size}
                selectedTemplateLabel={selectedTemplateLabel}
                company={company}
                role={role}
                customizeTab={customizeTab}
                setCustomizeTab={setCustomizeTab}
                previewAccentHex={previewAccentHex}
                setPreviewAccentHex={setPreviewAccentHex}
                previewFontSize={previewFontSize}
                setPreviewFontSize={setPreviewFontSize}
                previewSpacing={previewSpacing}
                setPreviewSpacing={setPreviewSpacing}
                customizePaperFont={customizePaperFont}
                customizePaperLH={customizePaperLH}
                customizePaperPadY={customizePaperPadY}
                styleReferenceFolder={styleReferenceFolder}
                candidateProfile={candidateProfile}
                user={user}
                signInForAts={signInForAts}
                atsOAuthBusy={atsOAuthBusy}
                storageFailures={storageFailures}
                customizeExportToast={customizeExportToast}
                onExportLayoutPdf={finalizeLayoutPdf}
                ensureLibraryRow={syncLibraryRowForShare}
              />
            ) : (
            <div className="fade-in">
              {fixCollisionNotice && (
                <div
                  role="status"
                  style={{
                    marginBottom: 16,
                    padding: "12px 16px",
                    background: "var(--amber-bg, rgba(180,83,9,0.12))",
                    border: "1px solid color-mix(in srgb, var(--amber-ink, #b45309) 28%, transparent)",
                    borderRadius: 10,
                    color: "var(--text)",
                    fontSize: 13,
                    lineHeight: 1.45,
                  }}
                >
                  <div style={{ fontWeight: 700, color: "var(--amber-ink, #92400e)" }}>
                    {fixCollisionNotice.count} fix{fixCollisionNotice.count === 1 ? "" : "es"} need{fixCollisionNotice.count === 1 ? "s" : ""} another pass
                  </div>
                  <div style={{ marginTop: 3 }}>
                    Two suggestions targeted the same résumé bullet. We applied the first safely and paused the other.
                  </div>
                  <div style={{ marginTop: 5, color: "var(--muted)" }}>
                    <strong style={{ color: "var(--text)" }}>Affected bullet:</strong> “{fixCollisionNotice.bulletExcerpt}”
                  </div>
                  <button
                    type="button"
                    onClick={() => { void rescoreTailorRatings(); }}
                    disabled={tailorRescoring}
                    style={{
                      marginTop: 9,
                      minHeight: 40,
                      padding: "8px 12px",
                      borderRadius: 8,
                      border: "1px solid color-mix(in srgb, var(--amber-ink, #b45309) 42%, transparent)",
                      background: "var(--card)",
                      color: "var(--amber-ink, #92400e)",
                      fontWeight: 700,
                      cursor: tailorRescoring ? "default" : "pointer",
                      opacity: tailorRescoring ? 0.6 : 1,
                    }}
                  >
                    {tailorRescoring ? "Re-checking…" : "Re-check match"}
                  </button>
                </div>
              )}
              {error && (
                <div
                  role="alert"
                  style={{
                    marginBottom: 16,
                    padding: "12px 16px",
                    background: "var(--red-bg)",
                    border: "1px solid rgba(248,113,113,0.2)",
                    borderRadius: 10,
                    color: "var(--red)",
                    fontSize: 13,
                    letterSpacing: -0.2,
                  }}
                >
                  {error}
                </div>
              )}

              {/* ── Results top bar — sticky, full width ── */}
              <header
                ref={resultsHeaderRef}
                className="rb-results-header"
                style={{
                  position: "sticky",
                  top: 0,
                  zIndex: 20,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 14,
                  paddingTop: 14,
                  paddingBottom: 14,
                  paddingLeft: "clamp(20px, 2.5vw, 36px)",
                  paddingRight: "clamp(20px, 2.5vw, 36px)",
                  background: "var(--bg)",
                  borderBottom: "1px solid var(--border)",
                  boxShadow: "0 2px 12px rgba(0,0,0,0.06)",
                  flexWrap: "wrap",
                }}
              >
                <div style={{ minWidth: 0, display: "flex", alignItems: "flex-start", gap: 10 }}>
                  {/* The peak, and it used to be the quietest thing on the page.
                   *
                   * Someone arrives here having just got a tailored résumé, and
                   * what read first was a red count of what is wrong down in the
                   * rail — the delivery was a grey page title above it. This tick
                   * is the whole of the fix on this line: the outcome is stated
                   * as an outcome, once, before anything asks for work. Nothing
                   * red belongs in this bar.
                   *
                   * Tint for the fill, ink for the glyph. `--green-ink` is the
                   * opaque TEXT colour and is a LIGHT green in dark mode, so a
                   * solid-green badge with a white tick measures ~1.9:1 there. */}
                  {queueUi && !generating ? (
                    <span
                      aria-hidden
                      style={{
                        flex: "none",
                        width: 26,
                        height: 26,
                        marginTop: 1,
                        borderRadius: 999,
                        display: "grid",
                        placeItems: "center",
                        background: "var(--green-bg, rgba(22,163,74,0.14))",
                        color: "var(--green-ink, #16a34a)",
                      }}
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                    </span>
                  ) : null}
                  <div style={{ minWidth: 0 }}>
                  <h2 id="rb-results-heading" style={{ fontSize: 20, fontWeight: 800, letterSpacing: -0.5, color: "var(--text)", margin: 0, lineHeight: 1.2 }}>
                    {/* Both states are true at the moment they are shown, and
                     * the rule lives in lib/tailorResultHeadline.ts so the
                     * claim is pinned rather than buried in a ternary here. */}
                    {tailorResultHeadline({
                      generating,
                      queueUi,
                      hasFolder: Boolean(result?.folder),
                      appliedCount: addressedGaps.size,
                    })}
                  </h2>
                  <p style={{ fontSize: 13, color: "var(--muted)", margin: "2px 0 0", letterSpacing: -0.1, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    <span>{[role, company].map((s) => s.trim()).filter(Boolean).join(" · ") || "Match results"}</span>
                    {user?.id && (
                      <TailorSaveStatusPill state={saveStatus.state} onRetry={retryTailorSave} />
                    )}
                  </p>
                  </div>
                </div>
                {/* Header action buttons */}
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0, flexWrap: "wrap" }}>
                  {/* Anonymous users get this too — the choice persists to localStorage
                      either way; only the Supabase mirror needs a session (see
                      lib/tailoringMode.ts saveTailoringMode). */}
                  <span title="How AI rewrites tailor to the JD. Applies to gap fixes and Boost." style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: 0.4 }}>AI style</span>
                    <TailoringModeSelector
                      value={resolveTailoringMode(tailoringMode)}
                      onChange={commitTailoringMode}
                    />
                  </span>
                  <Button
                    variant="outline"
                    size="default"
                    onClick={() => { if (!openBlankJob()) setTailorSidebarVisible(true); }}
                    disabled={tailorJobsAtCap}
                    title={tailorJobsAtCap
                      ? "Five jobs are open. Close one to add another."
                      : "Open another job description. This one stays on its tab."}
                    style={{
                      color: "var(--text)",
                      fontWeight: 650,
                      borderColor: "color-mix(in srgb, var(--accent) 45%, var(--border))",
                      background: "color-mix(in srgb, var(--accent) 8%, var(--surface))",
                      boxShadow: "0 1px 2px rgba(15, 23, 42, 0.06)",
                    }}
                  >
                    Try a different JD
                  </Button>
                  <Button
                    variant="outline"
                    size="default"
                    onClick={startOverTailor}
                    title="Try this job description with a different résumé"
                    style={{
                      color: "var(--text)",
                      fontWeight: 600,
                      borderColor: "var(--border-strong, var(--border))",
                      background: "var(--surface)",
                    }}
                  >
                    Try another résumé
                  </Button>
                  {/* Tailor exports through one fixed LaTeX layout, so the
                      visual templates live in the Template Builder. This
                      carries the résumé as it stands NOW (upload + accepted
                      rewrites + field edits) there and opens the gallery —
                      see lib/tailorTemplateHandoff.ts. */}
                  <Button
                    variant="outline"
                    size="default"
                    data-tailor-change-template
                    disabled={!tailorStructuredResume}
                    onClick={() => {
                      if (!tailorStructuredResume) return;
                      const url = handOffForTemplateChange(
                        applyFieldOverridesToStructured(
                          patchStructuredWithOverrides(tailorStructuredResume, tailorBulletAnalysis, tailorLineOverrides),
                          tailorFieldOverrides,
                        ),
                      );
                      if (url) router.push(url);
                      else setAnalyzeError("Couldn't carry this résumé to the templates. Try again, or download it first.");
                    }}
                    title={tailorStructuredResume
                      ? "Open this résumé in another template — your content comes with it"
                      : "Available once your résumé has been read"}
                    style={{
                      color: "var(--text)",
                      fontWeight: 600,
                      borderColor: "var(--border-strong, var(--border))",
                      background: "var(--surface)",
                    }}
                  >
                    Change template
                  </Button>
                </div>
              </header>

              {tailorResultsBuilding && (
                <TailorBuildProgressBanner statusMsg={statusMsg} />
              )}

              {showGenerateWebResearchPanel && result && !tailorResultsBuilding && (
                <BuilderWebResearchPanel
                  queries={searchQueries}
                  sources={searchSources}
                  live={generating}
                  badgeLabel={generating ? "Researching the web" : "Research used"}
                  intro={
                    hasSuggestResearch
                      ? <>Extra web research during PDF generation.</>
                      : <>Updates as we generate your PDF.</>
                  }
                />
              )}
              {tailorResultsBuilding && showGenerateWebResearchPanel && (searchQueries.length > 0 || searchSources.length > 0) && (
                <BuilderWebResearchPanel
                  queries={searchQueries}
                  sources={searchSources}
                  live
                  badgeLabel="Researching the web"
                  intro={<>Live search during this generate step.</>}
                />
              )}

              <style>{`
                .rb-results-body {
                  flex: 1;
                  min-height: 0;
                  display: flex;
                  flex-direction: column;
                  overflow: hidden;
                }
                .rb-tailor-workspace {
                  flex: 1;
                  min-height: 0;
                  display: grid;
                  grid-template-columns: auto minmax(420px, 0.9fr) minmax(600px, 1.1fr);
                  grid-template-rows: minmax(0, 1fr);
                  overflow: hidden;
                }
                .rb-tailor-workspace--queue {
                  grid-template-columns: minmax(420px, 0.88fr) minmax(620px, 1.12fr);
                }
                .tb-split-work-slot {
                  min-height: 0;
                  overflow-y: auto;
                  border-right: 1px solid var(--border);
                  display: flex;
                  flex-direction: column;
                }
                .tb-split-preview-slot {
                  min-height: 0;
                  overflow: hidden;
                  display: flex;
                  flex-direction: column;
                  background: color-mix(in srgb, var(--surface2) 72%, var(--bg));
                }
                .tb-split-preview-slot .rw-annotated-panel {
                  width: 100% !important;
                }
                .tb-split-preview-slot .az-resume-paper {
                  width: min(8.5in, 100%);
                }
                /* /tailor-2 desktop: the résumé stays pinned with its own
                   scroll while the queue column scrolls with the page
                   (field-asked: "the resume should stay stable there ...
                   it should have its own scroll"). The internal-scroll grid
                   above only binds when an ancestor bounds its height, which
                   the shell does not guarantee — so this is the sticky-rail
                   pattern instead, and the two clippers that would break
                   position:sticky are opened up in queue mode only. */
                @media (min-width: 1181px) {
                  .rb-results-body--queue { overflow: visible; }
                  .rb-tailor-workspace--queue { overflow: visible; grid-template-rows: none; }
                  .rb-tailor-workspace--queue .tb-split-work-slot { overflow: visible; }
                  .rb-tailor-workspace--queue .tb-split-preview-slot {
                    position: sticky;
                    top: var(--rb-results-header-h, 72px);
                    align-self: start;
                    height: calc(100dvh - var(--rb-results-header-h, 72px));
                    overflow-y: auto;
                    overscroll-behavior: contain;
                  }
                }
                @media (max-width: 1180px) {
                  .rb-tailor-workspace {
                    grid-template-columns: 1fr;
                    grid-template-rows: auto auto minmax(42vh, 1fr);
                    overflow-y: auto;
                  }
                  .tb-split-preview-slot { order: 2; min-height: 56vh; max-height: 72vh; border-bottom: 1px solid var(--border); }
                  .tb-split-work-slot { order: 3; border-right: none; overflow: visible; }
                }
                @media (max-width: 720px) {
                  .rb-results-header { align-items: flex-start !important; }
                  .rb-results-header > div:last-child { width: 100%; }
                  .tb-split-preview-slot { min-height: 62vh; max-height: 76vh; }
                }
              `}</style>
              <div className={`rb-results-body${queueUi ? " rb-results-body--queue" : ""}`}>
              {/* ── Gap-fix apply spinner — shown while a single fix is being applied to the preview ── */}

              {/* ── Apply feedback banner — shown above phase3 for visibility (only while busy) ── */}
              {(applyBusy || applyFeedback) && (
                <div
                  style={{
                    marginBottom: 16,
                    padding: "14px 18px",
                    borderRadius: 12,
                    border: applyFeedback && !applyBusy
                      ? "1px solid rgba(52,211,153,0.4)"
                      : "1px solid rgba(99,102,241,0.3)",
                    background: applyFeedback && !applyBusy
                      ? "rgba(52,211,153,0.06)"
                      : "rgba(99,102,241,0.06)",
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    flexWrap: "wrap",
                  }}
                >
                  {applyBusy ? (
                    <>
                      <svg width="16" height="16" viewBox="0 0 18 18" fill="none" style={{ animation: "spin 0.8s linear infinite", flexShrink: 0 }} aria-hidden>
                        <circle cx="9" cy="9" r="7" stroke="rgba(99,102,241,0.3)" strokeWidth="2.5"/>
                        <path d="M9 2a7 7 0 017 7" stroke="#818cf8" strokeWidth="2.5" strokeLinecap="round"/>
                      </svg>
                      <span style={{ fontSize: 13, fontWeight: 600, color: "#818cf8" }}>Applying changes to your résumé…</span>
                    </>
                  ) : applyFeedback ? (
                    <>
                      <span
                        aria-hidden
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: "50%",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                          color: "var(--green, #2f7d5a)",
                          background: "color-mix(in srgb, var(--green, #2f7d5a) 12%, var(--surface))",
                        }}
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                          <path d="M20 6L9 17l-5-5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text)" }}>
                          {applyFeedback.patchesApplied} change{applyFeedback.patchesApplied !== 1 ? "s" : ""} applied to your résumé
                          {applyFeedback.patchesFailed > 0 && (
                            <span style={{ marginLeft: 8, fontSize: 11, color: "var(--orange)", fontWeight: 600 }}>
                              ({applyFeedback.patchesFailed} couldn&apos;t be matched — bullets may have varied slightly)
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 2 }}>
                          {applyFeedback.rescoring
                            ? "Updating your match score…"
                            : "Score updated. Section counts refresh after re-analysis."}
                        </div>
                      </div>
                      {applyFeedback.rescoring ? (
                        <svg width="14" height="14" viewBox="0 0 18 18" fill="none" style={{ animation: "spin 0.8s linear infinite", flexShrink: 0 }} aria-hidden>
                          <circle cx="9" cy="9" r="7" stroke="rgba(52,211,153,0.3)" strokeWidth="2.5"/>
                          <path d="M9 2a7 7 0 017 7" stroke="var(--green,#34d399)" strokeWidth="2.5" strokeLinecap="round"/>
                        </svg>
                      ) : null}
                      <button
                        type="button"
                        aria-label="Dismiss change confirmation"
                        onClick={() => setApplyFeedback(null)}
                        style={{ background: "none", border: "none", cursor: "pointer", color: "var(--dim)", fontSize: 16, width: 40, height: 40, flexShrink: 0 }}
                      >✕</button>
                    </>
                  ) : null}
                </div>
              )}

              <section ref={resultsWorkspaceRef} className={`rb-tailor-workspace${queueUi ? " rb-tailor-workspace--queue" : ""}`} aria-labelledby="rb-results-heading" style={{ position: "relative" }}>
              {/* During a queue-UI Fix-everything pass the queue rows are the
                  progress surface — flashing the full overlay once per wave
                  would bury exactly the progression the waves exist to show. */}
              {(tailorRescoring || gapApplyBusy) && !(queueUi && fixAllBusy) && <RescanOverlay />}
              {displayRatings && isDetailedRatings(displayRatings) ? (
                <>
                  {/* The queue panel owns the whole left surface on /tailor-2:
                      score, chips, work, strengths, finish CTAs. Mounting the
                      legacy rail beside it would re-create the duplication the
                      redesign removes. The classic view keeps it unchanged. */}
                  {!queueUi && (
                  <TailorMatchSidebar
                    ratings={displayRatings}
                    hasSuggestions={suggestions.length > 0 && !generating}
                    strategicTips={strategicTips.length > 0 ? strategicTips : undefined}
                    interviewQuestions={interviewQuestions.length > 0 ? interviewQuestions : undefined}
                    activeTab={resultsActiveTab}
                    onActiveTabChange={setResultsActiveTab}
                    collapsed={matchSidebarCollapsed}
                    onCollapsedChange={setMatchSidebarCollapsed}
                    onFixEverything={() => { void fixEverything(); }}
                    openGapCount={openGapCount}
                    fixEverythingBusy={fixAllBusy}
                    fixEverythingAutoApply={fixAllAutoApply}
                    onFixEverythingAutoApplyChange={toggleFixAllAutoApply}
                  />
                  )}
                  <div className="tb-split-work-slot">
                    <TailorSkillsFollowUp
                      notice={skillsFollowUp}
                      onCreateSection={createSkillsSectionWith}
                      onDismiss={() => setSkillsFollowUp(null)}
                    />
                    {queueUi && (
                      <TailorQueuePanel
                        // Gated on there BEING a document to write into.
                        // handleAddEducation starts `if (!prev) return prev`,
                        // so without a structured résumé the entry is dropped
                        // while the form still closes and the score is still
                        // marked stale -- a silent no-op wearing the costume
                        // of a fix. Absent, the card degrades to instructions,
                        // which is what that path was built for.
                        onAddEducation={structuredUpload ? handleAddEducation : undefined}
                        onAddSkill={handleAddSkill}
                        onAddOwnBullet={addOwnBulletForGap}
                        structuredResume={structuredUpload?.structured ?? null}
                        ratings={displayRatings}
                        addressedGaps={addressedGaps}
                        addressedGapActions={addressedGapActions}
                        fixAllBusy={fixAllBusy}
                        pendingGapNames={fixAllPendingGaps}
                        attemptedNames={fixAllAttempted}
                        onFixAll={() => { void fixEverything(); }}
                        onFixSelected={(items) => {
                          // Original names, not normalized: these are the
                          // requirement texts the prompt is built from, and a
                          // lowercased, whitespace-collapsed copy is not the
                          // requirement.
                          void fixEverything(new Set(items.map((item) => item.name)), items);
                        }}
                        fetchFixSuggestions={fetchFixSuggestions}
                        applyFixSuggestion={applyFixSuggestion}
                        ignoredNames={ignoredGapNames}
                        onToggleIgnored={toggleIgnoredGap}
                        onSeeItem={seeAppliedItem}
                        onSeeBullet={(idx) => setTailorSelection({ kind: "bullet", idx })}
                        stale={scoreStale}
                        onImprove={() => { void improveViaAnalyze(); }}
                        improveBusy={improveBusy}
                        onInterviewPrep={openInterviewPrep}
                        requirementConcepts={requirementConcepts}
                        currentResumeText={effectiveCandidateProfile}
                        jobDescription={jd}
                        lineOverrides={tailorLineOverrides}
                        bulletAnalysis={tailorBulletAnalysis}
                        onUndoChange={undoResumeChange}
                        experienceRoles={experienceRoles}
                        aggressive={resolveTailoringMode(tailoringMode) === "aggressive"}
                        onApplyRoleTitle={
                          tailorStructuredResume
                            ? (index, title) => { applyExperienceTitleChange(index, title); }
                            : undefined
                        }
                      />
                    )}
                    {scoreStale && !gapApplyBusy && !queueUi && (
                      <div
                        role="status"
                        style={{
                          flexShrink: 0,
                          margin: "10px 12px 0",
                          padding: "8px 10px 8px 12px",
                          borderRadius: 999,
                          border: "1px solid color-mix(in srgb, var(--green, #2f7d5a) 28%, var(--border))",
                          background: "color-mix(in srgb, var(--green, #2f7d5a) 10%, var(--surface))",
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          minWidth: 0,
                        }}
                      >
                        <span
                          aria-hidden
                          style={{
                            width: 18, height: 18, borderRadius: "50%", flexShrink: 0,
                            display: "inline-flex", alignItems: "center", justifyContent: "center",
                            background: "color-mix(in srgb, var(--green, #2f7d5a) 18%, transparent)",
                            color: "var(--green, #2f7d5a)", fontSize: 11, fontWeight: 800,
                          }}
                        >
                          ✓
                        </span>
                        <span
                          style={{
                            flex: 1, minWidth: 0, fontSize: 12, fontWeight: 600, lineHeight: 1.3,
                            color: "var(--green, #2f7d5a)",
                            overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                          }}
                          title={user?.id
                            ? "Preview updated and saved. Match score is provisional until you re-check."
                            : "Preview updated. Match score is provisional until you re-check."}
                        >
                          {user?.id ? "Preview updated · saved" : "Preview updated"}
                          <span style={{ fontWeight: 500, color: "var(--muted)", marginLeft: 6 }}>
                            Score provisional
                          </span>
                        </span>
                        <button
                          type="button"
                          disabled={tailorRescoring}
                          onClick={() => { void rescoreTailorRatings(); }}
                          style={{
                            padding: "5px 10px", borderRadius: 999, border: "none",
                            background: "var(--accent)", color: "#fff",
                            fontSize: 12, fontWeight: 700, fontFamily: "inherit",
                            cursor: tailorRescoring ? "not-allowed" : "pointer",
                            opacity: tailorRescoring ? 0.65 : 1, flexShrink: 0,
                            whiteSpace: "nowrap",
                          }}
                        >
                          {tailorRescoring ? "Checking…" : "Re-check"}
                        </button>
                      </div>
                    )}
                    {!queueUi && (
                    <TailorMatchDetail
                      ratings={displayRatings}
                      headlineDraft={tailorHeadlineOverride}
                      onHeadlineDraftChange={handleHeadlineOverrideChange}
                      onRescoreTitle={tailorStructuredResume ? () => { void rescoreTailorRatings(); } : undefined}
                      titleRescoring={tailorRescoring}
                      experienceRoles={experienceRoles}
                      onRoleTitleChange={
                        tailorStructuredResume
                          ? (index, title) => { applyExperienceTitleChange(index, title); }
                          : undefined
                      }
                      onFixGap={(item: DetailedRatingItem, gapType) => {
                        void handleFixGap({
                          name: item.text,
                          notes: item.analysis ?? "",
                          type: gapType,
                        });
                      }}
                      onFixKeyword={(kw) => {
                        void handleFixGap({
                          name: kw,
                          notes: `This keyword is missing from the resume. Rewrite one of the most relevant existing bullets to naturally incorporate "${kw}" without fabricating experience.`,
                          type: "keyword",
                        });
                      }}
                      onAddSkills={tailorStructuredResume ? addSkillsToResume : undefined}
                      skillCategories={skillCategories}
                      onFixKeywords={fixKeywordsBatched}
                      onFixEverything={() => { void fixEverything(); }}
                      openGapCount={openGapCount}
                      fixEverythingBusy={fixAllBusy}
                      fixEverythingAutoApply={fixAllAutoApply}
                      onFixEverythingAutoApplyChange={toggleFixAllAutoApply}
                      onOpenInterviewPrep={openInterviewPrep}
                      activeGapFixIds={activeGapFixIds}
                      onGapFixActivate={(id) => setTailorSelection({ kind: "gapfix", id })}
                      gapFixBulletText={gapFixBulletText}
                      fixingGapName={gapFixLoading}
                      gapFixPanel={gapFixPanel}
                      gapFixError={gapFixError}
                      onApplyFix={applyGapFix}
                      onApplyAllGapFixes={applyAllGapFixes}
                      onSkipGapFix={skipGapFix}
                      onDismissFix={() => setGapFixPanel(null)}
                      addressedGaps={addressedGaps}
                      addressedGapActions={addressedGapActions}
                      gapFixDrafts={gapFixDrafts}
                      onGapFixDraftChange={(id, text) => {
                        setGapFixDrafts((prev) => ({ ...prev, [id]: text }));
                      }}
                      keyGap={suggestSummary || undefined}
                      strategicTips={strategicTips.length > 0 ? strategicTips : undefined}
                      interviewQuestions={interviewQuestions.length > 0 ? interviewQuestions : undefined}
                      onGetSuggestions={() => { void getSuggestions(); }}
                      suggestionsLoading={generating}
                      hasSuggestions={suggestions.length > 0 && !generating}
                      onApplyAllSuggestions={() => { void applySelectedSuggestions(); }}
                      applyBusy={applyBusy}
                      activeTab={resultsActiveTab}
                      onActiveTabChange={setResultsActiveTab}
                    />
                    )}
                    {result.diff.length > 0 && (
                      <div id="rb-results-diff" style={{ margin: "16px 20px", borderRadius: "var(--radius-xl)", border: "1px solid var(--border)", background: "var(--surface)", padding: "18px 20px" }}>
                        <DiffView key={result.folder ?? "diff"} diff={result.diff} adds={result.adds} removes={result.removes} rationales={result.rationales} baseFolder={result.baseFolder} baseLoaded={result.baseLoaded} jdKeywords={jdKeywords} />
                      </div>
                    )}
                    {result.sources.length > 0 && (
                      <div style={{ margin: "0 20px 16px", borderRadius: "var(--radius-xl)", border: "1px solid var(--border)", background: "var(--surface)", padding: "18px 20px" }}>
                        <SourcesPanel sources={result.sources} embedded />
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="tb-split-work-slot" style={{ gridColumn: "1 / 3" }}>

              {/* Legacy flat criteria breakdown (old schema fallback) */}
              {ratings && !isDetailedRatings(ratings) && ratings.criteria.length > 0 && (
                <div
                  style={{
                    marginBottom: 16,
                    borderRadius: "var(--radius-xl)",
                    border: "1px solid var(--border)",
                    background: "var(--surface)",
                    boxShadow: "var(--shadow-card)",
                    padding: "18px 20px 20px",
                  }}
                >
                  <div style={{ fontSize: 11, fontWeight: 700, color: "var(--dim)", letterSpacing: 0.35, textTransform: "uppercase", marginBottom: 10 }}>
                    Match breakdown
                  </div>
                  <p style={{ margin: "0 0 12px", fontSize: 12, color: "var(--dim)", lineHeight: 1.45 }}>
                    One row per job requirement.
                  </p>
                  <MatchBreakdownCards
                    criteria={ratings.criteria}
                    onImprove={improveResumeAfterResult}
                    onFixGap={(gap) => void handleFixGap({ name: gap.name, notes: gap.notes })}
                    fixingGap={gapFixLoading}
                    addressedGaps={addressedGaps}
                    gapFixPanel={gapFixPanel}
                    gapFixError={gapFixError}
                    onApplyFix={applyGapFix}
                    onDismissFix={() => setGapFixPanel(null)}
                    generating={generating}
                    gapFixDrafts={gapFixDrafts}
                    onGapFixDraftChange={(id, text) => {
                      setGapFixDrafts((prev) => ({ ...prev, [id]: text }));
                    }}
                  />
                  {/* Phase 3 — Re-score button when gaps have been addressed */}
                  {addressedGaps.size > 0 && (
                    <div style={{ marginTop: 14, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 12, color: "var(--green, #34d399)", fontWeight: 600 }}>
                        ✓ {addressedGaps.size} gap{addressedGaps.size > 1 ? "s" : ""} addressed
                      </span>
                      <button
                        type="button"
                        disabled={tailorRescoring}
                        onClick={() => { void rescoreTailorRatings(); }}
                        style={{
                          padding: "5px 12px",
                          borderRadius: 7,
                          border: "1px solid rgba(52,211,153,0.4)",
                          background: "rgba(52,211,153,0.08)",
                          color: "var(--green, #34d399)",
                          fontSize: 12,
                          fontWeight: 600,
                          fontFamily: "inherit",
                          cursor: tailorRescoring ? "not-allowed" : "pointer",
                          opacity: tailorRescoring ? 0.6 : 1,
                        }}
                      >
                        {tailorRescoring ? "Scoring…" : "Re-score match →"}
                      </button>
                    </div>
                  )}

                </div>
              )}

              {result.diff.length > 0 && (
                <div id="rb-results-diff" style={{ margin: "16px 20px", borderRadius: "var(--radius-xl)", border: "1px solid var(--border)", background: "var(--surface)", padding: "18px 20px" }}>
                  <DiffView key={result.folder ?? "diff"} diff={result.diff} adds={result.adds} removes={result.removes} rationales={result.rationales} baseFolder={result.baseFolder} baseLoaded={result.baseLoaded} jdKeywords={jdKeywords} />
                </div>
              )}

              {result.sources.length > 0 && (
                <div style={{ margin: "0 20px 16px", borderRadius: "var(--radius-xl)", border: "1px solid var(--border)", background: "var(--surface)", padding: "18px 20px" }}>
                  <SourcesPanel sources={result.sources} embedded />
                </div>
              )}

              </div>
              )}

                <div className="tb-split-preview-slot">
                  <TailorPreviewPane
                    extractedText={(candidateProfile ?? "").trim()}
                    resumeHeader={resumeHeaderLines}
                    company={company}
                    role={role}
                    bulletAnalysis={tailorPreviewBullets}
                    structuredResume={tailorStructuredResume}
                    previewLineOverrides={tailorLineOverrides}
                    gapFixTargetBulletIndices={gapFixTargetIndices}
                    tailorGapFixHighlights={tailorGapFixHighlights}
                    tailorAppliedBulletIndices={tailorAppliedBulletIndices}
                    appliedPillPairs={appliedPillPairs}
                    keywordHighlightTerms={keywordHighlightTerms}
                    fieldOverrides={tailorFieldOverrides}
                    onFieldEdit={setTailorFieldOverride}
                    onBulletOp={applyTailorBulletOp}
                    rewriteEdits={tailorRewriteEdits}
                    patchBulletRewrite={patchTailorBulletRewrite}
                    patchPreviewLine={patchTailorPreviewLine}
                    selectedBulletIndex={tailorSelectedBulletIdx}
                    onBulletLinkedSelect={(bulletIdx) => {
                      // ALWAYS record the click. Previously bulletIdx was used
                      // only as a boolean test before a tab switch, so clicking a
                      // highlighted bullet while the gapfix tab was already open
                      // did nothing at all — the reported "clicking the
                      // highlighted text doesn't open the suggestion box".
                      setTailorSelection({ kind: "bullet", idx: bulletIdx });
                      if (gapFixPanel?.suggestions?.length && gapFixTargetIndices.includes(bulletIdx)) {
                        setResultsActiveTab("gapfix");
                      } else if (suggestions.length > 0 && !generating) {
                        setResultsActiveTab("fixes");
                      }
                    }}
                  />
                </div>
              </section>

              </div>{/* rb-results-body */}
            </div>
            )
          ) : null}


        </div>
      </main>

    </div>
  );
}

/* ── Resume paper preview (plain text → paper-style render) ─────────────── */

function buildResumeHighlightMatcher(
  highlightOriginals: string[],
  combinedByLineIndex: string[],
): (lineIndex: number) => boolean {
  const originals = highlightOriginals.map((o) => o.trim()).filter(Boolean);
  return (lineIndex: number) => {
    const block = (combinedByLineIndex[lineIndex] ?? "").trim();
    if (!block) return false;
    return originals.some((o) => resumeLineMatchesSuggestionOriginal(block, o));
  };
}

/** First accepted suggestion matching this line (stricter than pending highlights on merged blocks). */
function firstAcceptedSuggestionMatchingLine(
  line: string,
  suggestions: Suggestion[],
  acceptedIds: ReadonlySet<string>,
): Suggestion | null {
  for (const s of suggestions) {
    if (!acceptedIds.has(s.id)) continue;
    if (resumeLineMatchesAcceptedSuggestionHighlight(line, s.original)) return s;
  }
  return null;
}

/** First suggestion in list order whose `original` matches the résumé line (same rules as highlight). */
function firstSuggestionMatchingLine(
  line: string,
  suggestions: Suggestion[],
  predicate: (s: Suggestion) => boolean,
): Suggestion | null {
  for (const s of suggestions) {
    if (!predicate(s)) continue;
    if (resumeLineMatchesSuggestionOriginal(line, s.original)) return s;
  }
  return null;
}

/** Signed-out gate for ATS — API requires a real Supabase `user_id`. */
function ResumeBuilderAtsSignInPrompt({
  oauthBusy,
  onSignInWithGoogle,
  compact,
}: {
  oauthBusy: boolean;
  onSignInWithGoogle: () => void | Promise<void>;
  compact?: boolean;
}) {
  return (
    <div
      style={{
        padding: compact ? "4px 0 2px" : "4px 0 8px",
        fontSize: 13,
        color: "var(--muted)",
        lineHeight: 1.55,
      }}
    >
      <p style={{ margin: "0 0 12px", color: "var(--text)" }}>
        ATS and job match requires a signed-in account — the server ties your PDF and source to your user id.
      </p>
      <button
        type="button"
        onClick={() => void onSignInWithGoogle()}
        disabled={oauthBusy}
        style={{
          fontSize: 13,
          fontWeight: 600,
          padding: "10px 18px",
          minHeight: 44,
          borderRadius: "var(--radius)",
          border: "1px solid var(--border)",
          background: "var(--accent)",
          color: "#fff",
          cursor: oauthBusy ? "wait" : "pointer",
          fontFamily: "inherit",
          opacity: oauthBusy ? 0.7 : 1,
        }}
      >
        {oauthBusy ? "Opening Google…" : "Sign in with Google"}
      </button>
    </div>
  );
}

/** Template-studio handoff — post-compile screen aligned with Resunova "Customize preview" (Figma). */
function TemplateCustomizePostResult({
  generating,
  statusMsg,
  router,
  setResult,
  setPreview,
  result,
  atsLoading,
  atsResult,
  atsError,
  runAtsCheck,
  acceptedCount,
  selectedTemplateLabel,
  company,
  role,
  customizeTab,
  setCustomizeTab,
  previewAccentHex,
  setPreviewAccentHex,
  previewFontSize,
  setPreviewFontSize,
  previewSpacing,
  setPreviewSpacing,
  customizePaperFont,
  customizePaperLH,
  customizePaperPadY,
  styleReferenceFolder,
  candidateProfile,
  user,
  signInForAts,
  atsOAuthBusy,
  storageFailures,
  customizeExportToast,
  onExportLayoutPdf,
  ensureLibraryRow,
}: {
  generating: boolean;
  statusMsg: string;
  router: { push: (href: string) => void };
  setResult: (v: GenerationResult | null) => void;
  setPreview: (v: string) => void;
  result: GenerationResult;
  atsLoading: boolean;
  atsResult: AtsResult | null;
  atsError: string | null;
  runAtsCheck: (folder: string, updateMatchScore?: boolean) => void;
  acceptedCount: number;
  selectedTemplateLabel: string;
  company: string;
  role: string;
  customizeTab: "style" | "sections" | "add";
  setCustomizeTab: (t: "style" | "sections" | "add") => void;
  previewAccentHex: string;
  setPreviewAccentHex: (h: string) => void;
  previewFontSize: "small" | "standard" | "large";
  setPreviewFontSize: (s: "small" | "standard" | "large") => void;
  previewSpacing: "compact" | "balanced" | "spacious";
  setPreviewSpacing: (s: "compact" | "balanced" | "spacious") => void;
  customizePaperFont: number;
  customizePaperLH: number;
  customizePaperPadY: number;
  styleReferenceFolder: string;
  candidateProfile: string | null;
  user: User | null;
  signInForAts: () => Promise<void>;
  atsOAuthBusy: boolean;
  storageFailures: { artifact: "pdf" | "tex"; reason: string }[];
  customizeExportToast: string | null;
  onExportLayoutPdf: (mode: "save" | "download") => Promise<void>;
  ensureLibraryRow: () => Promise<void>;
}) {
  const roleCompany = [role, company].map((s) => s.trim()).filter(Boolean).join(" · ") || "Your résumé";
  const fitsOne =
    !atsLoading && atsResult ? atsResult.stats.page_count <= 1 : null;

  return (
    <div className="fade-in rb-template-customize" style={{ marginBottom: 12 }}>
      <style>{`
        .rb-template-customize-grid {
          display: grid;
          grid-template-columns: minmax(280px, 2.55fr) minmax(252px, 0.52fr);
          gap: clamp(16px, 2.2vw, 28px);
          align-items: start;
        }
        @media (max-width: 1100px) {
          .rb-template-customize-grid {
            grid-template-columns: minmax(260px, 2.1fr) minmax(240px, 0.62fr);
          }
        }
        @media (max-width: 960px) {
          .rb-template-customize-grid { grid-template-columns: 1fr; }
        }
      `}</style>

      {generating && (
        <div
          role="status"
          aria-live="polite"
          aria-busy="true"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 14,
            marginBottom: 20,
            padding: "16px 20px",
            borderRadius: "var(--radius-xl)",
            background: "var(--accent-bg)",
            border: "1px solid var(--border)",
            boxShadow: "var(--shadow-card)",
          }}
        >
          <Spinner size={22} />
          <div style={{ minWidth: 0, flex: 1, textAlign: "left" }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text)", letterSpacing: -0.2 }}>
              Still compiling…
            </div>
            <div style={{ fontSize: 12, color: "var(--muted)", lineHeight: 1.45, marginTop: 2 }}>
              {statusMsg || "Saving PDF — almost there."}
            </div>
          </div>
        </div>
      )}

      {customizeExportToast ? (
        <div
          role="status"
          style={{
            marginBottom: 16,
            padding: "12px 16px",
            borderRadius: "var(--radius-xl)",
            background: "rgba(52,211,153,0.12)",
            border: "1px solid rgba(52,211,153,0.35)",
            fontSize: 13,
            fontWeight: 600,
            color: "var(--text)",
            lineHeight: 1.45,
          }}
        >
          {customizeExportToast}
        </div>
      ) : null}

      <nav aria-label="Breadcrumb" style={{ fontSize: 12, color: "var(--dim)", marginBottom: 14 }}>
        <Link href={tailorHref({ intentJob: true })} style={{ color: "var(--accent)", textDecoration: "none", fontWeight: 600 }}>
          Resume Builder
        </Link>
        <span style={{ margin: "0 8px", opacity: 0.45 }} aria-hidden>›</span>
        <Link href="/template-builder/" style={{ color: "var(--accent)", textDecoration: "none", fontWeight: 600 }}>
          Templates
        </Link>
        <span style={{ margin: "0 8px", opacity: 0.45 }} aria-hidden>›</span>
        <span style={{ color: "var(--text)", fontWeight: 700 }}>Customize</span>
      </nav>

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: 20,
          marginBottom: 18,
        }}
      >
        <div style={{ minWidth: 0, flex: "1 1 260px" }}>
          <h2
            id="rb-results-heading"
            style={{
              fontSize: 26,
              fontWeight: 800,
              letterSpacing: -0.65,
              color: "var(--text)",
              margin: "0 0 8px",
              lineHeight: 1.15,
            }}
          >
            Review the final resume before export
          </h2>
          <p style={{ margin: 0, fontSize: 14, color: "var(--muted)", lineHeight: 1.55, maxWidth: 540 }}>
            Adjust layout-safe options only. Your accepted improvements stay intact and ATS-friendly.
          </p>
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 10, minWidth: 200 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", justifyContent: "flex-end" }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text)", letterSpacing: -0.2, textAlign: "right" }}>
              {selectedTemplateLabel} — {roleCompany}
            </span>
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                padding: "4px 10px",
                borderRadius: 999,
                background: "rgba(52,211,153,0.14)",
                color: "var(--green)",
                whiteSpace: "nowrap",
              }}
            >
              ATS safe
            </span>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "flex-end" }}>
            <button
              type="button"
              onClick={() => {
                setResult(null);
                setPreview("");
                router.push("/template-builder/");
              }}
              style={{
                padding: "10px 18px",
                minHeight: 44,
                borderRadius: 10,
                border: "1px solid #cbd5e1",
                background: "#fff",
                color: "var(--text)",
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              Back to templates
            </button>
            <button
              type="button"
              disabled={
                generating
                || (!(candidateProfile ?? "").trim() && !result.folder)
              }
              onClick={() => { void onExportLayoutPdf("download"); }}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "10px 20px",
                minHeight: 44,
                borderRadius: 10,
                border: "none",
                background:
                  generating || (!(candidateProfile ?? "").trim() && !result.folder)
                    ? "#94a3b8"
                    : "#1d4ed8",
                color: "#fff",
                fontSize: 13,
                fontWeight: 600,
                cursor:
                  generating || (!(candidateProfile ?? "").trim() && !result.folder)
                    ? "not-allowed"
                    : "pointer",
                fontFamily: "inherit",
              }}
            >
              {generating ? "Working…" : "Download PDF →"}
            </button>
          </div>
        </div>
      </div>

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          padding: "12px 16px",
          borderRadius: 12,
          background: "#fff",
          border: "1px solid #e2e8f0",
          marginBottom: 22,
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
          {atsLoading ? (
            <span style={{ fontSize: 12, fontWeight: 600, color: "var(--muted)" }}>Checking page length…</span>
          ) : atsResult ? (
            <span
              style={{
                fontSize: 12,
                fontWeight: 700,
                padding: "4px 10px",
                borderRadius: 999,
                background: fitsOne ? "rgba(52,211,153,0.14)" : "rgba(251,191,36,0.16)",
                color: fitsOne ? "var(--green)" : "var(--orange)",
              }}
            >
              {atsResult.stats.page_count === 1 ? "Fits 1 page" : `${atsResult.stats.page_count} pages`}
            </span>
          ) : atsError ? (
            <span style={{ fontSize: 12, fontWeight: 600, color: "var(--orange)" }}>Length check unavailable</span>
          ) : (
            <span style={{ fontSize: 12, fontWeight: 600, color: "var(--muted)" }}>PDF ready</span>
          )}
          {acceptedCount > 0 ? (
            <span
              style={{
                fontSize: 12,
                fontWeight: 700,
                padding: "4px 10px",
                borderRadius: 999,
                background: "rgba(59,130,246,0.12)",
                color: "#1d4ed8",
              }}
            >
              {acceptedCount} improvements applied
            </span>
          ) : null}
          <span style={{ fontSize: 12, color: "var(--muted)" }}>
            Template: <strong style={{ color: "var(--text)", fontWeight: 600 }}>{selectedTemplateLabel}</strong>
          </span>
        </div>
        <span style={{ fontSize: 12, color: "var(--dim)" }}>
          Style controls update the live preview instantly. <strong style={{ color: "var(--text)", fontWeight: 600 }}>Download PDF</strong> exports the compiled LaTeX file (not shown here).
        </span>
      </div>

      <div className="rb-template-customize-grid">
        <div id="rb-customize-preview" style={{ minWidth: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 10, flexWrap: "wrap", gap: 8 }}>
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: "var(--dim)",
                textTransform: "uppercase",
                letterSpacing: 0.4,
              }}
            >
              Live preview (HTML)
            </span>
            <span style={{ fontSize: 12, color: "var(--muted)" }}>Accent, size, spacing</span>
          </div>
          <div
            style={{
              borderRadius: 12,
              overflow: "auto",
              maxHeight: 580,
              border: `1px solid ${previewAccentHex}33`,
              background: "#f1f5f9",
              boxShadow: "0 8px 28px rgba(15,23,42,0.08)",
            }}
          >
            <ResumePaperView
              text={(candidateProfile ?? "").trim() || "—"}
              highlightOriginals={[]}
              templateFolder={styleReferenceFolder}
              baseFontPx={customizePaperFont}
              lineHeight={customizePaperLH}
              paperPaddingY={customizePaperPadY}
              sectionAccentColor={previewAccentHex}
            />
          </div>
          <p style={{ fontSize: 12, color: "var(--dim)", lineHeight: 1.45, marginTop: 10, marginBottom: 0 }}>
            This paper reflects your Style tab (fast, client-side). It is not pixel-identical to LaTeX. Use{" "}
            <strong style={{ color: "var(--text)" }}>Download PDF</strong> or <strong style={{ color: "var(--text)" }}>Save</strong> for the real exported file.
          </p>
        </div>

        <aside
          style={{
            background: "#fff",
            border: "1px solid #e2e8f0",
            borderRadius: 14,
            padding: "18px 16px 16px",
            boxShadow: "0 1px 3px rgba(15,23,42,0.06)",
            minWidth: 0,
          }}
        >
          <div
            role="tablist"
            aria-label="Customize"
            style={{ display: "flex", gap: 4, marginBottom: 16, borderBottom: "1px solid #e2e8f0", paddingBottom: 12 }}
          >
            {(
              [
                ["style", "Style"],
                ["sections", "Sections"],
                ["add", "Add details"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={customizeTab === id}
                onClick={() => setCustomizeTab(id)}
                style={{
                  flex: 1,
                  padding: "8px 6px",
                  borderRadius: 8,
                  border: "none",
                  background: customizeTab === id ? "rgba(29,78,216,0.1)" : "transparent",
                  color: customizeTab === id ? "#1d4ed8" : "var(--muted)",
                  fontWeight: 600,
                  fontSize: 13,
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                {label}
              </button>
            ))}
          </div>

          {customizeTab === "style" && (
            <div>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  color: "var(--dim)",
                  marginBottom: 8,
                  textTransform: "uppercase",
                  letterSpacing: 0.35,
                }}
              >
                Accent color
              </div>
              <div style={{ display: "flex", gap: 10, marginBottom: 20, flexWrap: "wrap" }}>
                {CUSTOMIZE_ACCENT_SWATCHES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={`Accent ${s.id}`}
                    aria-pressed={previewAccentHex === s.hex}
                    onClick={() => setPreviewAccentHex(s.hex)}
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: "50%",
                      background: s.hex,
                      border: previewAccentHex === s.hex ? "3px solid #fff" : "2px solid #e2e8f0",
                      boxShadow: previewAccentHex === s.hex ? `0 0 0 2px ${s.hex}` : "none",
                      cursor: "pointer",
                      padding: 0,
                    }}
                  />
                ))}
              </div>

              <div
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  color: "var(--dim)",
                  marginBottom: 8,
                  textTransform: "uppercase",
                  letterSpacing: 0.35,
                }}
              >
                Font size
              </div>
              <div
                style={{
                  display: "flex",
                  borderRadius: 10,
                  border: "1px solid #e2e8f0",
                  overflow: "hidden",
                  marginBottom: 18,
                }}
              >
                {(["small", "standard", "large"] as const).map((sz, i) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setPreviewFontSize(sz)}
                    style={{
                      flex: 1,
                      padding: "10px 8px",
                      border: "none",
                      borderLeft: i ? "1px solid #e2e8f0" : "none",
                      background: previewFontSize === sz ? "#f1f5f9" : "#fff",
                      fontWeight: 600,
                      fontSize: 12,
                      color: previewFontSize === sz ? "var(--text)" : "var(--muted)",
                      cursor: "pointer",
                      fontFamily: "inherit",
                    }}
                  >
                    {sz === "small" ? "Small" : sz === "standard" ? "Standard" : "Large"}
                  </button>
                ))}
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, marginBottom: 14 }}>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    padding: "4px 10px",
                    borderRadius: 999,
                    background: fitsOne === true ? "rgba(52,211,153,0.14)" : fitsOne === false ? "rgba(251,191,36,0.14)" : "rgba(148,163,184,0.12)",
                    color: fitsOne === true ? "var(--green)" : fitsOne === false ? "var(--orange)" : "var(--muted)",
                  }}
                >
                  {atsLoading ? "Checking fit…" : fitsOne === true ? "Fits 1 page" : fitsOne === false ? "Multi-page" : "Page fit"}
                </span>
                <div
                  style={{
                    display: "flex",
                    flex: "1 1 160px",
                    borderRadius: 10,
                    border: "1px solid #e2e8f0",
                    overflow: "hidden",
                    minWidth: 0,
                  }}
                >
                  {(["compact", "balanced", "spacious"] as const).map((sp, i) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => setPreviewSpacing(sp)}
                      style={{
                        flex: 1,
                        padding: "8px 6px",
                        border: "none",
                        borderLeft: i ? "1px solid #e2e8f0" : "none",
                        background: previewSpacing === sp ? "#f1f5f9" : "#fff",
                        fontWeight: 600,
                        fontSize: 11,
                        color: previewSpacing === sp ? "var(--text)" : "var(--muted)",
                        cursor: "pointer",
                        fontFamily: "inherit",
                      }}
                    >
                      {sp === "compact" ? "Compact" : sp === "balanced" ? "Balanced" : "Spacious"}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => document.getElementById("rb-customize-preview")?.scrollIntoView({ behavior: "smooth", block: "start" })}
                style={{
                  width: "100%",
                  padding: "10px 14px",
                  marginBottom: 18,
                  borderRadius: 10,
                  border: "1px dashed #cbd5e1",
                  background: "#f8fafc",
                  fontSize: 12,
                  fontWeight: 600,
                  color: "var(--text)",
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                Auto-fit
              </button>

              <div
                style={{
                  borderTop: "1px solid #e2e8f0",
                  paddingTop: 14,
                  marginTop: 4,
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text)", marginBottom: 8 }}>
                  Add missing details
                </div>
                <p style={{ fontSize: 12, color: "var(--muted)", lineHeight: 1.5, margin: "0 0 10px" }}>
                  Use this when the resume lacks important info.
                </p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
                  <button
                    type="button"
                    onClick={() => setCustomizeTab("add")}
                    style={{
                      padding: "8px 12px",
                      borderRadius: 8,
                      border: "1px solid #e2e8f0",
                      background: "#fff",
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: "pointer",
                      fontFamily: "inherit",
                    }}
                  >
                    Add skill +
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomizeTab("add")}
                    style={{
                      padding: "8px 12px",
                      borderRadius: 8,
                      border: "1px solid #e2e8f0",
                      background: "#fff",
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: "pointer",
                      fontFamily: "inherit",
                    }}
                  >
                    Add experience +
                  </button>
                </div>
                <span style={{ fontSize: 11, color: "var(--dim)" }}>Structured fields only — switch to the Add details tab.</span>
              </div>

            </div>
          )}

          {customizeTab === "sections" && (
            <div>
              <p style={{ fontSize: 13, color: "var(--muted)", lineHeight: 1.55, margin: "0 0 12px" }}>
                Reorder sections in the template gallery before you compile. Drag-and-drop here is limited to section order — not arbitrary
                page layout — so exports stay ATS-safe.
              </p>
              <button
                type="button"
                onClick={() => router.push("/template-builder/")}
                style={{
                  padding: "10px 16px",
                  borderRadius: 10,
                  border: "1px solid #1d4ed8",
                  background: "#fff",
                  color: "#1d4ed8",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                Open Templates
              </button>
            </div>
          )}

          {customizeTab === "add" && (
            <div>
              <p style={{ fontSize: 13, color: "var(--muted)", lineHeight: 1.55, margin: "0 0 12px" }}>
                Add content only through structured résumé fields (profile, upload, or manual form) — not free-form canvas edits.
              </p>
              <Link
                href="/profile"
                style={{
                  display: "inline-block",
                  padding: "10px 16px",
                  borderRadius: 10,
                  background: "#1d4ed8",
                  color: "#fff",
                  fontSize: 13,
                  fontWeight: 600,
                  textDecoration: "none",
                  fontFamily: "inherit",
                }}
              >
                Edit profile
              </Link>
            </div>
          )}

          <div style={{ marginTop: 18, paddingTop: 14, borderTop: "1px solid #e2e8f0", display: "flex", flexDirection: "column", gap: 10 }}>
            <button
              type="button"
              onClick={() => { void onExportLayoutPdf("save"); }}
              disabled={
                generating
                || (!(candidateProfile ?? "").trim() && !result.folder)
              }
              style={{
                width: "100%",
                padding: "12px 16px",
                minHeight: 44,
                borderRadius: 10,
                border: "none",
                background:
                  generating || (!(candidateProfile ?? "").trim() && !result.folder)
                    ? "#e2e8f0"
                    : "var(--surface2)",
                color: "var(--text)",
                fontSize: 13,
                fontWeight: 600,
                cursor:
                  generating || (!(candidateProfile ?? "").trim() && !result.folder)
                    ? "not-allowed"
                    : "pointer",
                fontFamily: "inherit",
              }}
            >
              {generating ? "Saving…" : "Save PDF"}
            </button>
          </div>
        </aside>
      </div>

      {storageFailures.length > 0 && (
        <div
          style={{
            marginTop: 18,
            padding: "14px 18px",
            background: "rgba(251,191,36,0.08)",
            border: "1px solid rgba(251,191,36,0.35)",
            borderRadius: 12,
            fontSize: 12,
            color: "var(--text)",
            lineHeight: 1.5,
          }}
        >
          <div style={{ fontWeight: 700, color: "var(--orange)", marginBottom: 6, fontSize: 11, letterSpacing: 0.3, textTransform: "uppercase" }}>
            Cloud backup incomplete
          </div>
          {storageFailures.map((f, i) => (
            <div key={i} style={{ color: "var(--muted)" }}>
              <strong style={{ color: "var(--text)" }}>{f.artifact === "tex" ? ".tex source" : "PDF"}</strong> didn&apos;t upload:{" "}
              {f.reason}
            </div>
          ))}
        </div>
      )}

      {result.folder && result.pdfUrl && !generating ? (
        <div style={{ marginTop: 16 }}>
          <ResumePublicLinkSettings
            folder={result.folder}
            userId={user?.id ?? null}
            templateFlow
            collapseAsDetails
            ensureLibraryRow={ensureLibraryRow}
          />
        </div>
      ) : null}

      <div
        style={{
          marginTop: 18,
          borderRadius: 12,
          border: "1px solid #e2e8f0",
          background: "#fff",
          padding: "16px 18px",
        }}
      >
        <div style={{ fontSize: 11, fontWeight: 700, color: "var(--dim)", letterSpacing: 0.35, textTransform: "uppercase", marginBottom: 10 }}>
          ATS &amp; job match{user?.id && atsResult ? ` — ${atsResult.score}` : ""}
        </div>
        {!user?.id ? (
          <ResumeBuilderAtsSignInPrompt oauthBusy={atsOAuthBusy} onSignInWithGoogle={signInForAts} compact />
        ) : (
          <>
        {atsLoading && (
          <div style={{ padding: 12, textAlign: "center", color: "var(--dim)", fontSize: 13 }}>Running ATS &amp; job match…</div>
        )}
        {atsError && !atsLoading && (
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, fontSize: 12, color: "var(--red)" }}>
            Couldn&apos;t run ATS analysis: {atsError}
            {result.folder ? (
              <button
                type="button"
                onClick={() => runAtsCheck(result.folder!)}
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  padding: "8px 14px",
                  minHeight: 40,
                  background: "var(--surface2)",
                  border: "1px solid var(--border)",
                  borderRadius: 8,
                  color: "var(--text)",
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                Retry
              </button>
            ) : null}
          </div>
        )}
        {atsResult && !atsLoading && (
          <AtsPanel result={atsResult} rechecking={atsLoading} onRecheck={() => result.folder && runAtsCheck(result.folder)} />
        )}
          </>
        )}
      </div>
    </div>
  );
}

type BuilderPaperInteractive = {
  suggestions: Suggestion[];
  acceptedIds: Set<string>;
  rejectedIds: Set<string>;
  selectedSuggestionId: string | null;
  onLineSelectSuggestion: (id: string) => void;
};

/** HTML paper: fix glued tokens, space before `**`, render `**x**` as <strong> */
function normalizePaperLineDisplayString(raw: string): string {
  let s = raw.replace(/([A-Za-z0-9)])(\*\*)/g, "$1 $2");
  // Month after lowercase letter (ScienceAug) — word boundary does not sit between e and A.
  s = s.replace(
    /([a-z])(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)(?=\d|[\s,;–—]|$)/gi,
    "$1 $2",
  );
  s = s.replace(
    /([A-Z])(Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Oct|Nov|Dec)(?=\d|[\s,;–—]|$)/g,
    "$1 $2",
  );
  s = s.replace(/([a-z])(May)(?=\d)/gi, "$1 $2");
  // Year run into school name (2024University)
  s = s.replace(/(\d{4})(University|College|School|Institute)\b/gi, "$1 $2");
  // CountyBaltimore-style glue; skip McDonald (single lc after uppercase)
  s = s.replace(/([a-z])([A-Z][a-z]{3,})\b/g, (m, a: string, b: string, offset: number, str: string) => {
    const prev = offset > 0 ? str[offset - 1] : "";
    if (/[A-Z]/.test(prev) && a.length === 1) return m;
    return `${a} ${b}`;
  });
  s = s.replace(/\|(?=[A-Za-z])/g, "| ");
  return s;
}

function paperLineDisplayContent(text: string): ReactNode {
  const s = normalizePaperLineDisplayString(text);
  const parts = s.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    const m = /^\*\*(.+)\*\*$/.exec(part);
    if (m) return <strong key={idx}>{m[1]}</strong>;
    return <span key={idx}>{part}</span>;
  });
}

function ResumePaperView({
  text,
  highlightOriginals,
  interactiveSuggestions,
  templateFolder,
  baseFontPx = 10.5,
  lineHeight = 1.55,
  paperPaddingY = 28,
  paperPaddingX = 32,
  sectionAccentColor = "#0f172a",
  gapFixHighlights = [],
  appliedHighlights = [],
}: {
  text: string;
  highlightOriginals: string[];
  /** When set, paper mirrors Analyze: clickable rows, accepted text replaces line, accent ring on linked card. */
  interactiveSuggestions?: BuilderPaperInteractive;
  /** LaTeX `reference_folder` — selects sans vs serif and name treatment to approximate the gallery template. */
  templateFolder?: string | null;
  /** Optional typography for template "Customize preview" (does not affect exported PDF). */
  baseFontPx?: number;
  lineHeight?: number;
  /** Bullets currently being targeted by the open gap-fix panel — shown with purple highlight. */
  gapFixHighlights?: string[];
  /** Bullets that were just applied via gap fix — shown with green highlight. */
  appliedHighlights?: string[];
  paperPaddingY?: number;
  paperPaddingX?: number;
  /** Section titles + rules (accent swatch in customize preview). */
  sectionAccentColor?: string;
}) {
  const folder = templateFolder ?? "";
  const isMalta = folder === "MaltaCV_Modern";
  const isHarshibar = folder === "Harshibar_Template1";
  /** Match canonical Harshibar PDF density in the HTML paper preview (github.com/harshibar/resume). */
  const harshibarCompactPreview = isHarshibar;
  const resolvedLineHeight = harshibarCompactPreview ? Math.min(lineHeight, 1.42) : lineHeight;
  const nameCenteredCaps = !isMalta && !isHarshibar;
  const fontFamily =
    isMalta || isHarshibar
      ? "'Inter', 'Helvetica Neue', Arial, sans-serif"
      : "'Georgia', 'Times New Roman', serif";
  const { paperLines, combinedMatchByLine } = useMemo(() => {
    const raw = text.split("\n");
    const paperLines = dedupeRepeatedLeadingResumeHeader(raw);
    return {
      paperLines,
      combinedMatchByLine: computeCombinedMatchTextByLineIndex(paperLines),
    };
  }, [text]);
  const lineMatchesHighlight = useMemo(
    () => buildResumeHighlightMatcher(highlightOriginals, combinedMatchByLine),
    [highlightOriginals, combinedMatchByLine],
  );
  const lineMatchesGapFix = useMemo(
    () => buildResumeHighlightMatcher(gapFixHighlights, combinedMatchByLine),
    [gapFixHighlights, combinedMatchByLine],
  );
  const lineMatchesApplied = useMemo(
    () => buildResumeHighlightMatcher(appliedHighlights, combinedMatchByLine),
    [appliedHighlights, combinedMatchByLine],
  );
  const ic = interactiveSuggestions;

  const { nameLineIndex, subtitleLineIndex } = nameAndSubtitleLineIndices(paperLines);

  const isAllCaps = (t: string) =>
    t.length > 2 &&
    t === t.toUpperCase() &&
    /[A-Z]/.test(t) &&
    !/^[•\-–*|\u2022\u00b7]/.test(t) &&
    !/^\.\s+\S/.test(t);
  const isBullet = (t: string) => /^[•\-–*|\u2022\u00b7]/.test(t) || /^\.\s+\S/.test(t.trim());
  const stripPaperBulletPrefix = (body: string) =>
    body
      .replace(/^[•\-–*|\u2022\u00b7]\s*/, "")
      .replace(/^\.\s+(?=\S)/, "")
      .trim();
  const isSectionHeadingLike = (t: string) =>
    /^(technical skills|skills|experience|work experience|professional experience|education|projects|summary|profile|certifications|awards|publications|languages)$/i.test(t.trim());
  const splitLabelAndValue = (t: string): { label: string; value: string } | null => {
    const m = t.match(/^([^:]{2,42}):(\s*)(.+)$/);
    if (!m) return null;
    const label = m[1].trim();
    const value = m[3].trim();
    if (label.split(/\s+/).length > 5) return null;
    return { label, value };
  };

  const rowInteractiveProps = (
    _line: string,
    baseStyle: React.CSSProperties,
    linkSug: Suggestion | null,
    acceptedSug: Suggestion | null,
  ): React.HTMLAttributes<HTMLDivElement> => {
    if (!ic || !linkSug) return { style: baseStyle };
    const linked = ic.selectedSuggestionId === linkSug.id;
    return {
      role: "button",
      tabIndex: 0,
      "aria-label": `Suggestion: ${acceptedSug ? "accepted change" : "pending improvement"}. Press to show in list.`,
      style: {
        ...baseStyle,
        cursor: "pointer",
        ...(linked ? { boxShadow: "inset 0 0 0 2px var(--accent)" } : {}),
      },
      onClick: () => ic.onLineSelectSuggestion(linkSug.id),
      onKeyDown: (e: React.KeyboardEvent) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          ic.onLineSelectSuggestion(linkSug.id);
        }
      },
    };
  };

  return (
    <div style={{
      background: "#fff",
      borderRadius: 6,
      boxShadow: "0 2px 16px rgba(0,0,0,0.10)",
      padding: `${paperPaddingY}px ${paperPaddingX}px ${Math.max(28, paperPaddingY + 18)}px`,
      fontFamily,
      fontSize: baseFontPx,
      lineHeight: resolvedLineHeight,
      color: "#1e293b",
      minHeight: 480,
    }}>
      {(() => {
        const renderedAcceptedSuggestionIds = new Set<string>();
        return paperLines.map((line, i) => {
          const t = line.trim();
          if (!t) return <div key={i} style={{ height: harshibarCompactPreview ? 4 : 7 }} />;
          if (isPlaceholderResumeHeaderLine(line) && i !== nameLineIndex) return null;

          const matchText = (combinedMatchByLine[i] ?? "").trim() || t;
          const acceptedSug = ic
            ? firstAcceptedSuggestionMatchingLine(t, ic.suggestions, ic.acceptedIds) ??
              (matchText.trim() !== t.trim()
                ? firstAcceptedSuggestionMatchingLine(matchText, ic.suggestions, ic.acceptedIds)
                : null)
            : null;

          // Guardrail: one accepted suggestion should render once in the preview.
          if (acceptedSug) {
            if (renderedAcceptedSuggestionIds.has(acceptedSug.id)) {
              return <div key={i} style={{ display: "none" }} aria-hidden />;
            }
            renderedAcceptedSuggestionIds.add(acceptedSug.id);
          }

          const linkSug = ic
            ? firstSuggestionMatchingLine(matchText, ic.suggestions, s => !ic.rejectedIds.has(s.id))
            : null;
          const pendingHighlight = ic && linkSug && !ic.acceptedIds.has(linkSug.id);
          const highlightedPlain = !ic && lineMatchesHighlight(i);
          const suggestionRowLinked = Boolean(ic && linkSug && ic.selectedSuggestionId === linkSug.id);

          const amber: React.CSSProperties = {
            background: "rgba(245,158,11,0.12)",
            borderLeft: "3px solid #f59e0b",
            paddingLeft: 6,
            marginLeft: -9,
            borderRadius: "0 3px 3px 0",
          };
          const green: React.CSSProperties = {
            background: "rgba(52,211,153,0.14)",
            borderLeft: "3px solid rgb(34, 197, 94)",
            paddingLeft: 6,
            marginLeft: -9,
            borderRadius: "0 3px 3px 0",
          };
          // Purple: currently targeted by an open gap-fix panel
          const purple: React.CSSProperties = {
            background: "rgba(139,92,246,0.12)",
            borderLeft: "3px solid #8b5cf6",
            paddingLeft: 6,
            marginLeft: -9,
            borderRadius: "0 3px 3px 0",
            transition: "background 0.3s, border-color 0.3s",
          };

          const isGapFixTarget = lineMatchesGapFix(i);
          const isJustApplied  = lineMatchesApplied(i);

          let hlStyle: React.CSSProperties = {};
          // Gap-fix targets take highest priority so they're clearly visible
          if (isGapFixTarget)       hlStyle = purple;
          else if (isJustApplied)   hlStyle = green;
          else if (acceptedSug)     hlStyle = green;
          else if (pendingHighlight && linkSug) hlStyle = stripeStyleForPriority(linkSug.priority);
          else if (pendingHighlight || highlightedPlain) hlStyle = amber;

          if (i === nameLineIndex) {
            if (nameCenteredCaps) {
              return (
                <div key={i} style={{ fontSize: 15, fontWeight: 700, letterSpacing: 0.5, marginBottom: 2, textAlign: "center", textTransform: "uppercase" }}>
                  {paperLineDisplayContent(stripBareLocationSuffixFromNameLine(t))}
                </div>
              );
            }
            const nameSize = isMalta ? 18 : 19;
            return (
              <div
                key={i}
                style={{
                  fontSize: nameSize,
                  fontWeight: 700,
                  letterSpacing: -0.35,
                  marginBottom: 2,
                  lineHeight: 1.15,
                  textAlign: "left",
                  color: "#0f172a",
                  textTransform: "none",
                }}
              >
                {paperLineDisplayContent(stripBareLocationSuffixFromNameLine(t))}
              </div>
            );
          }
          if (subtitleLineIndex >= 0 && i === subtitleLineIndex && !isAllCaps(t)) {
            if (isBareLocationLabelLine(t)) return null;
            return (
              <div key={i} style={{ fontSize: 10, color: "#64748b", textAlign: nameCenteredCaps ? "center" : "left", marginBottom: harshibarCompactPreview ? 5 : 8 }}>
                {paperLineDisplayContent(t)}
              </div>
            );
          }
          if (isAllCaps(t) || isSectionHeadingLike(t)) {
            const headingText = isAllCaps(t) ? t : t.toUpperCase();
            return (
              <div key={i} style={{ marginTop: harshibarCompactPreview ? 9 : 14, marginBottom: harshibarCompactPreview ? 3 : 4 }}>
                <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: 1, color: sectionAccentColor, marginBottom: harshibarCompactPreview ? 3 : 5 }}>{headingText}</div>
                <div
                  role="presentation"
                  aria-hidden
                  style={{
                    height: 1,
                    background: sectionAccentColor,
                    opacity: 0.5,
                    borderRadius: 1,
                    marginBottom: harshibarCompactPreview ? 6 : 10,
                  }}
                />
              </div>
            );
          }
          /* One logical paragraph / bullet is often split across lines with the same combined match text.
             Render only one visual row for that logical line to avoid stacked highlight strips and extra gaps. */
          const mergedCur = (combinedMatchByLine[i] ?? "").trim();
          const mergedPrevLine = i > 0 ? (combinedMatchByLine[i - 1] ?? "").trim() : "";
          const mergedNextLine = i + 1 < paperLines.length ? (combinedMatchByLine[i + 1] ?? "").trim() : "";
          const mergedGroupContinuation = i > 0 && mergedCur !== "" && mergedCur === mergedPrevLine;
          const mergedGroupStart = mergedCur !== "" && mergedCur !== mergedPrevLine && mergedCur === mergedNextLine;
          if (mergedGroupContinuation) {
            return <div key={i} style={{ display: "none" }} aria-hidden />;
          }
          const mergedDisplay = mergedGroupStart
            ? stripPaperBulletPrefix(mergedCur)
            : null;

          const strippedPhysical = stripPaperBulletPrefix(t);
          const strippedMerged = mergedCur ? stripPaperBulletPrefix(mergedCur) : strippedPhysical;
          /** Wrapped bullets hide continuation rows; display must use the merged block so text is not cut off. */
          const bulletBodyDefault = strippedMerged.trim() ? strippedMerged : strippedPhysical;
          const innerFromAccepted = acceptedSug
            ? (stripPaperBulletPrefix(acceptedSug.suggested.trim()).split("\n")[0]?.trim() ||
                bulletBodyDefault)
            : bulletBodyDefault;

          if (isBullet(t)) {
            if (!innerFromAccepted.trim()) return null;
            const base: React.CSSProperties = {
              display: "flex",
              alignItems: "flex-start",
              gap: 6,
              marginBottom: harshibarCompactPreview ? 2 : 4,
              paddingLeft: 6,
              paddingTop: suggestionRowLinked ? 2 : 0,
              paddingBottom: suggestionRowLinked ? 2 : 0,
              overflow: "visible",
              ...hlStyle,
            };
            const p = rowInteractiveProps(line, base, linkSug, acceptedSug);
            const lineMark = linkSug ? ({ "data-rb-sug-line": linkSug.id } as React.HTMLAttributes<HTMLDivElement>) : {};
            return (
              <div key={i} {...p} {...lineMark}>
                <span style={{ flexShrink: 0, marginTop: 1 }}>•</span>
                <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>{paperLineDisplayContent(innerFromAccepted)}</span>
              </div>
            );
          }
          const renderText = mergedDisplay ?? t;
          const labelSplit = splitLabelAndValue(renderText);
          const lineNode = acceptedSug
            ? paperLineDisplayContent(innerFromAccepted)
            : labelSplit
              ? (
                <>
                  <strong>{labelSplit.label}:</strong>{" "}
                  {paperLineDisplayContent(labelSplit.value)}
                </>
              )
              : paperLineDisplayContent(renderText);
          const base: React.CSSProperties = { marginBottom: harshibarCompactPreview ? 2 : 4, ...hlStyle };
          const p = rowInteractiveProps(line, base, linkSug, acceptedSug);
          const lineMark = linkSug ? ({ "data-rb-sug-line": linkSug.id } as React.HTMLAttributes<HTMLDivElement>) : {};
          return <div key={i} {...p} {...lineMark}>{lineNode}</div>;
        });
      })()}
    </div>
  );
}

/* ── Suggestions panel ───────────────────────────────────────────────────── */

/** Thumbnail art matches `referenceFolder` sent to the server — not hardcoded to one style. */
type TemplateThumbKind = "classic" | "harshibar" | "malta";

function templateThumbKindFromFolder(referenceFolder: string): TemplateThumbKind {
  if (referenceFolder === "Harshibar_Template1") return "harshibar";
  if (referenceFolder === "MaltaCV_Modern") return "malta";
  return "classic";
}

function TemplateStyleThumbSvg({ kind }: { kind: TemplateThumbKind }) {
  if (kind === "harshibar") {
    return (
      <svg viewBox="0 0 200 260" width="100%" xmlns="http://www.w3.org/2000/svg">
        <rect width="200" height="260" fill="#fff" />
        <text x="12" y="21" fontSize="10.5" fontWeight="700" fill="#0f172a" fontFamily="Arial,sans-serif">John A. Smith</text>
        <text x="12" y="31" fontSize="5.5" fill="#475569" fontFamily="Arial,sans-serif">john@email.com · (555) 123-4567 · San Francisco</text>
        <line x1="12" y1="36" x2="188" y2="36" stroke="#0f172a" strokeWidth="0.8" />
        <text x="12" y="47" fontSize="6.5" fontWeight="700" fill="#0f172a" fontFamily="Arial,sans-serif" letterSpacing="1">EXPERIENCE</text>
        <line x1="12" y1="50" x2="188" y2="50" stroke="#cbd5e1" strokeWidth="0.4" />
        <text x="12" y="59" fontSize="6.5" fontWeight="700" fill="#0f172a" fontFamily="Arial,sans-serif">Software Engineer</text>
        <text x="188" y="59" fontSize="5.5" fill="#64748b" fontFamily="Arial,sans-serif" textAnchor="end">2022–Present</text>
        <text x="12" y="67" fontSize="6" fill="#475569" fontFamily="Arial,sans-serif">Google, Inc. · Mountain View, CA</text>
        <rect x="16" y="72" width="164" height="3" rx="1" fill="#e2e8f0" />
        <rect x="16" y="77" width="148" height="3" rx="1" fill="#e2e8f0" />
        <text x="12" y="90" fontSize="6.5" fontWeight="700" fill="#0f172a" fontFamily="Arial,sans-serif" letterSpacing="1">EDUCATION</text>
        <line x1="12" y1="93" x2="188" y2="93" stroke="#cbd5e1" strokeWidth="0.4" />
        <text x="12" y="102" fontSize="6.5" fontWeight="700" fill="#0f172a" fontFamily="Arial,sans-serif">B.S. Computer Science</text>
        <text x="12" y="110" fontSize="6" fill="#475569" fontFamily="Arial,sans-serif">Stanford University</text>
        <text x="12" y="123" fontSize="6.5" fontWeight="700" fill="#0f172a" fontFamily="Arial,sans-serif" letterSpacing="1">SKILLS</text>
        <line x1="12" y1="126" x2="188" y2="126" stroke="#cbd5e1" strokeWidth="0.4" />
        <rect x="12" y="132" width="40" height="7" rx="2" fill="#dbeafe" />
        <rect x="56" y="132" width="35" height="7" rx="2" fill="#dbeafe" />
        <rect x="95" y="132" width="45" height="7" rx="2" fill="#dbeafe" />
      </svg>
    );
  }
  if (kind === "malta") {
    const accent = "#E25822";
    return (
      <svg viewBox="0 0 200 260" width="100%" xmlns="http://www.w3.org/2000/svg">
        <rect width="200" height="260" fill="#fff" />
        <text x="12" y="22" fontSize="11" fontWeight="700" fill="#0f172a" fontFamily="Arial,sans-serif" letterSpacing="-0.2">Alex Rivera</text>
        <text x="12" y="32" fontSize="5.5" fill="#64748b" fontFamily="Arial,sans-serif">alex@email.com · Boston, MA</text>
        <rect x="12" y="37" width="56" height="2.5" rx="0.5" fill={accent} />
        <text x="12" y="52" fontSize="6.5" fontWeight="700" fill={accent} fontFamily="Arial,sans-serif" letterSpacing="0.5">EXPERIENCE</text>
        <rect x="12" y="55" width="176" height="0.9" fill={accent} opacity="0.35" />
        <text x="12" y="66" fontSize="6.5" fontWeight="700" fill="#0f172a" fontFamily="Arial,sans-serif">Product Analyst</text>
        <text x="188" y="66" fontSize="5.5" fill="#64748b" fontFamily="Arial,sans-serif" textAnchor="end">2019–2023</text>
        <text x="12" y="74" fontSize="5.8" fill="#555" fontFamily="Arial,sans-serif">Northwind · Remote</text>
        <rect x="16" y="79" width="152" height="2.8" rx="0.5" fill="#f1f5f9" />
        <text x="12" y="94" fontSize="6.5" fontWeight="700" fill={accent} fontFamily="Arial,sans-serif" letterSpacing="0.5">SKILLS</text>
        <rect x="12" y="97" width="176" height="0.9" fill={accent} opacity="0.35" />
        <rect x="12" y="104" width="82" height="22" rx="3" fill="none" stroke={accent} strokeWidth="0.6" opacity="0.9" />
        <rect x="98" y="104" width="82" height="22" rx="3" fill="none" stroke={accent} strokeWidth="0.6" opacity="0.9" />
        <rect x="18" y="110" width="56" height="2.5" rx="0.5" fill="#fed7aa" />
        <rect x="18" y="115" width="48" height="2.5" rx="0.5" fill="#fed7aa" />
        <rect x="104" y="110" width="52" height="2.5" rx="0.5" fill="#fed7aa" />
        <rect x="104" y="115" width="44" height="2.5" rx="0.5" fill="#fed7aa" />
        <text x="12" y="140" fontSize="6.5" fontWeight="700" fill={accent} fontFamily="Arial,sans-serif" letterSpacing="0.5">EDUCATION</text>
        <rect x="12" y="143" width="176" height="0.9" fill={accent} opacity="0.35" />
        <text x="12" y="154" fontSize="6.2" fontWeight="700" fill="#0f172a" fontFamily="Arial,sans-serif">B.S. Economics</text>
        <text x="12" y="162" fontSize="5.8" fill="#555" fontFamily="Arial,sans-serif">State University</text>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 200 260" width="100%" xmlns="http://www.w3.org/2000/svg">
      <rect width="200" height="260" fill="#fff" />
      <text x="100" y="20" fontSize="11" fontWeight="700" fill="#0f172a" fontFamily="Georgia,serif" textAnchor="middle" letterSpacing="1">JENNIFER SMITH</text>
      <text x="100" y="29" fontSize="5.5" fill="#475569" fontFamily="Georgia,serif" textAnchor="middle">jennifer@email.com · (555) 010-2030 · New York</text>
      <rect x="12" y="34" width="176" height="1.2" fill="#0f172a" />
      <text x="100" y="45" fontSize="6.5" fontWeight="700" fill="#0f172a" fontFamily="Georgia,serif" textAnchor="middle" letterSpacing="0.8">PROFESSIONAL SUMMARY</text>
      <rect x="12" y="49" width="176" height="3" rx="0.5" fill="#e2e8f0" />
      <rect x="12" y="54" width="160" height="3" rx="0.5" fill="#e2e8f0" />
      <text x="12" y="67" fontSize="6.5" fontWeight="700" fill="#0f172a" fontFamily="Georgia,serif" letterSpacing="0.8">WORK EXPERIENCE</text>
      <rect x="12" y="70" width="176" height="0.8" fill="#0f172a" />
      <text x="12" y="79" fontSize="6.5" fontWeight="700" fill="#0f172a" fontFamily="Georgia,serif">Senior Product Designer</text>
      <text x="188" y="79" fontSize="5.5" fill="#64748b" fontFamily="Georgia,serif" textAnchor="end">2021–Present</text>
      <text x="12" y="87" fontSize="6" fill="#475569" fontFamily="Georgia,serif" fontStyle="italic">Acme Labs, San Francisco, CA</text>
      <rect x="16" y="92" width="160" height="2.8" rx="0.5" fill="#e2e8f0" />
      <rect x="16" y="97" width="148" height="2.8" rx="0.5" fill="#e2e8f0" />
      <text x="12" y="110" fontSize="6.5" fontWeight="700" fill="#0f172a" fontFamily="Georgia,serif" letterSpacing="0.8">EDUCATION</text>
      <rect x="12" y="113" width="176" height="0.8" fill="#0f172a" />
      <text x="12" y="122" fontSize="6.5" fontWeight="700" fill="#0f172a" fontFamily="Georgia,serif">BFA, Graphic Design</text>
      <text x="12" y="130" fontSize="6" fill="#475569" fontFamily="Georgia,serif" fontStyle="italic">State University, Boston</text>
    </svg>
  );
}

function ResumeStyleTemplateGrid({
  styleReferenceFolder,
  setStyleReferenceFolder,
}: {
  styleReferenceFolder: string;
  setStyleReferenceFolder: (folder: string) => void;
}) {
  const templates = useMemo(() => distinctStyleTemplates(), []);
  const defaultFolder = templates[0]?.referenceFolder;

  useEffect(() => {
    if (defaultFolder && styleReferenceFolder !== defaultFolder) {
      setStyleReferenceFolder(defaultFolder);
    }
  }, [defaultFolder, styleReferenceFolder, setStyleReferenceFolder]);

  if (!hasMultipleStyleTemplates()) {
    const t = templates[0];
    if (!t) return null;
    return (
      <p style={{ margin: 0, fontSize: 12, color: "var(--muted)", lineHeight: 1.5 }}>
        PDF layout: <strong style={{ color: "var(--text)" }}>{t.label}</strong> (ATS-friendly).
      </p>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
        {templates.map((t) => {
          const selected = styleReferenceFolder === t.referenceFolder;
          const isAts = true;
          const thumbKind = templateThumbKindFromFolder(t.referenceFolder);
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setStyleReferenceFolder(t.referenceFolder)}
              style={{
                flex: "1 1 160px",
                textAlign: "left",
                padding: 0,
                borderRadius: 10,
                border: selected ? "2.5px solid var(--accent)" : "1.5px solid var(--border)",
                background: "var(--surface2)",
                cursor: "pointer",
                fontFamily: "inherit",
                overflow: "hidden",
                boxShadow: selected ? "0 0 0 3px color-mix(in srgb, var(--accent) 15%, transparent)" : "none",
                transition: "border-color 0.15s, box-shadow 0.15s",
              }}
            >
              <div style={{
                background: "#f8fafc",
                borderBottom: "1px solid var(--border)",
                padding: "8px 8px 0",
              }}
              >
                <div style={{
                  background: "#fff",
                  borderRadius: "2px 2px 0 0",
                  boxShadow: "0 1px 4px rgba(15,23,42,0.10)",
                  overflow: "hidden",
                  aspectRatio: "8.5 / 11",
                }}
                >
                  <TemplateStyleThumbSvg kind={thumbKind} />
                </div>
              </div>
              <div style={{ padding: "9px 12px 10px", display: "flex", alignItems: "center", gap: 8 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text)", letterSpacing: -0.2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {t.label}
                  </div>
                </div>
                {isAts && (
                  <span style={{
                    flexShrink: 0,
                    padding: "2px 6px", borderRadius: 99,
                    border: "1px solid rgba(52,211,153,0.35)",
                    background: "rgba(52,211,153,0.08)",
                    color: "var(--green)",
                    fontSize: 9, fontWeight: 700, letterSpacing: 0.2,
                  }}>ATS</span>
                )}
                {selected && (
                  <div style={{
                    width: 16, height: 16, borderRadius: "50%",
                    background: "var(--accent)", flexShrink: 0,
                    display: "flex", alignItems: "center", justifyContent: "center",
                  }}
                  >
                    <svg width="8" height="8" viewBox="0 0 8 8" fill="none">
                      <path d="M1.5 4l1.8 1.8L6.5 2.5" stroke="#fff" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>

    </div>
  );
}

/** Prominent progress while tailor PDF generate runs on the results page. */
function RescanOverlay() {
  const steps = [
    "CHECKING QUALIFICATIONS",
    "ANALYZING RESPONSIBILITIES",
    "MATCHING KEYWORDS",
  ];
  return (
    <div
      aria-live="polite"
      aria-busy="true"
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 40,
        backdropFilter: "blur(4px)",
        WebkitBackdropFilter: "blur(4px)",
        background: "rgba(255,255,255,0.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          background: "#fff",
          borderRadius: 20,
          boxShadow: "0 8px 40px rgba(0,0,0,0.14)",
          padding: "36px 40px",
          width: 340,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 20,
        }}
      >
        {/* spinner icon */}
        <div
          style={{
            width: 56,
            height: 56,
            borderRadius: 14,
            background: "#f1f5f9",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <svg
            width={28}
            height={28}
            viewBox="0 0 28 28"
            fill="none"
            style={{ animation: "spin 0.9s linear infinite" }}
            aria-hidden
          >
            <circle cx={14} cy={14} r={11} stroke="#e2e8f0" strokeWidth={3} />
            <path d="M14 3a11 11 0 0111 11" stroke="#6366f1" strokeWidth={3} strokeLinecap="round" />
          </svg>
        </div>

        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 17, fontWeight: 700, color: "#0f172a", letterSpacing: -0.4, marginBottom: 6 }}>
            Refining Your Match
          </div>
          <div style={{ fontSize: 13, color: "#64748b", lineHeight: 1.5 }}>
            Analyzing your updated résumé against the job description…
          </div>
        </div>

        <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 8 }}>
          {steps.map((step, i) => (
            <div
              key={step}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "9px 14px",
                borderRadius: 10,
                background: "#f8fafc",
                fontSize: 11,
                fontWeight: 700,
                color: "#475569",
                letterSpacing: 0.4,
              }}
            >
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  flexShrink: 0,
                  background: i === 0 ? "#6366f1" : i === 1 ? "#a855f7" : "#3b82f6",
                  animation: `pulse ${0.9 + i * 0.3}s ease-in-out infinite`,
                }}
              />
              {step}
            </div>
          ))}
        </div>

        <div style={{ fontSize: 11, color: "#94a3b8", letterSpacing: 0.3, fontWeight: 600 }}>
          USUALLY TAKES 3–8 SECONDS
        </div>
      </div>
    </div>
  );
}

function TailorBuildProgressBanner({ statusMsg }: { statusMsg: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="fade-in"
      style={{
        display: "flex",
        alignItems: "flex-start",
        gap: 14,
        marginBottom: 16,
        padding: "16px 18px",
        borderRadius: 14,
        border: "1px solid color-mix(in srgb, var(--accent) 35%, transparent)",
        background: "var(--accent-bg)",
        boxShadow: "var(--shadow-card)",
      }}
    >
      <Spinner size={24} />
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text)", letterSpacing: -0.3, marginBottom: 4 }}>
          Generating your tailored PDF
        </div>
        <div style={{ fontSize: 12, color: "var(--muted)", lineHeight: 1.45 }}>
          {statusMsg.trim() || "Tailoring content, compiling PDF, and scoring match…"}
        </div>
      </div>
    </div>
  );
}

/** Live web research queries + citation sources (suggestions or generate stream). */
function BuilderWebResearchPanel({
  queries,
  sources,
  live,
  badgeLabel,
  intro,
}: {
  queries: string[];
  sources: { title: string | null; url: string }[];
  live?: boolean;
  badgeLabel: string;
  intro: ReactNode;
}) {
  const pending = live && queries.length === 0 && sources.length === 0;
  if (!live && queries.length === 0 && sources.length === 0) return null;

  return (
    <div style={{ marginBottom: 16 }} className="fade-in">
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          fontSize: 11,
          fontWeight: 600,
          color: "var(--dim)",
          letterSpacing: -0.1,
          marginBottom: 8,
          textTransform: "uppercase",
        }}
      >
        <span>Live web research</span>
        <span
          style={{
            fontSize: 9,
            padding: "2px 7px",
            borderRadius: 999,
            background: "rgba(52,211,153,0.12)",
            color: "var(--green)",
            letterSpacing: 0,
            textTransform: "none",
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
          }}
        >
          <span
            style={{
              width: 6,
              height: 6,
              borderRadius: "50%",
              background: "var(--green)",
              animation: live ? "pulse-bg 1.4s ease-in-out infinite" : undefined,
            }}
          />
          {badgeLabel}
        </span>
      </div>
      <p style={{ fontSize: 11, color: "var(--muted)", lineHeight: 1.45, margin: "0 0 10px", letterSpacing: -0.05 }}>
        {intro}
      </p>
      <div
        style={{
          background: "var(--surface)",
          border: "1px solid var(--border)",
          borderRadius: 10,
          padding: "12px 14px",
          maxHeight: 220,
          overflow: "auto",
          display: "flex",
          flexDirection: "column",
          gap: 10,
        }}
      >
        {pending ? (
          <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 12, color: "var(--muted)" }}>
            <Spinner size={16} />
            <span>Starting web search…</span>
          </div>
        ) : null}
        {queries.map((q, i) => (
          <div
            key={`wrq-${i}`}
            style={{
              display: "flex",
              alignItems: "flex-start",
              gap: 8,
              fontSize: 12,
              color: "var(--text)",
              lineHeight: 1.45,
            }}
          >
            <span style={{ flexShrink: 0, marginTop: 1 }}>🔍</span>
            <span>
              <span style={{ color: "var(--dim)" }}>Searching:</span>{" "}
              <span style={{ color: "var(--text)", fontWeight: 500 }}>&ldquo;{q}&rdquo;</span>
            </span>
          </div>
        ))}
        {sources.length > 0 && (
          <div
            style={{
              borderTop: queries.length ? "1px solid var(--border)" : "none",
              paddingTop: queries.length ? 10 : 0,
              display: "flex",
              flexDirection: "column",
              gap: 6,
            }}
          >
            <div
              style={{
                fontSize: 10,
                color: "var(--dim)",
                letterSpacing: 0.3,
                textTransform: "uppercase",
                fontWeight: 600,
              }}
            >
              Citing
            </div>
            {sources.map((s, i) => {
              let domain = s.url;
              try {
                domain = new URL(s.url).hostname.replace(/^www\./, "");
              } catch {
                /* leave */
              }
              return (
                <a
                  key={`wrs-${i}`}
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 8,
                    fontSize: 11,
                    color: "var(--accent)",
                    textDecoration: "none",
                    lineHeight: 1.45,
                  }}
                >
                  <span style={{ flexShrink: 0, marginTop: 1, color: "var(--dim)" }}>↳</span>
                  <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    <span style={{ color: "var(--text)" }}>{s.title || domain}</span>
                    <span style={{ color: "var(--dim)" }}> — {domain}</span>
                  </span>
                </a>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

/** Drop-zone loader while résumé PDF/DOCX is read and text is extracted. */
function BuilderUploadExtractLoader({
  stepsDone,
}: {
  stepsDone: number;
}) {
  // Mounted only while uploadingPdf, so the rotation's lifetime is the load's.
  const tip = useRotatingTip(UPLOAD_LOADER_TIPS);
  const stepRow = (label: string, stepIndex: number, isLast: boolean) => {
    const done = stepsDone > stepIndex;
    const active = stepsDone === stepIndex;
    return (
      <div
        key={label}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "6px 0",
          borderBottom: isLast ? "none" : "1px solid var(--border)",
          color: done || active ? "var(--text)" : "var(--dim)",
        }}
      >
        <span style={{ width: 20, height: 20, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
          {done ? (
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden>
              <circle cx="10" cy="10" r="9" fill="rgba(52,211,153,0.2)" stroke="rgb(34,197,94)" strokeWidth="1.5" />
              <path d="M6 10l2.5 2.5L14 7" stroke="rgb(22,101,52)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : active ? (
            <Spinner size={16} />
          ) : (
            <span style={{
              width: 16, height: 16, borderRadius: "50%",
              border: "2px solid var(--border)",
              background: "var(--surface2)",
            }} aria-hidden />
          )}
        </span>
        <span style={{ fontSize: 13, fontWeight: active || done ? 600 : 500, letterSpacing: -0.2, flex: 1 }}>
          {label}
        </span>
      </div>
    );
  };

  return (
    <div
      className="fade-in rb-suggest-loader-card"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="rb-suggest-loader-topshine" aria-hidden />
      <div style={{ padding: "16px 18px 14px" }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 12, marginBottom: 12 }}>
          <div style={{
            width: 40, height: 40, borderRadius: 10, flexShrink: 0,
            background: "var(--accent-bg)",
            border: "1px solid color-mix(in srgb, var(--accent) 20%, transparent)",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}
          >
            <Spinner size={20} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 700, letterSpacing: -0.35, color: "var(--text)", marginBottom: 3 }}>
              Reading your résumé
            </div>
            <p style={{ margin: 0, fontSize: 12, color: "var(--muted)", lineHeight: 1.45, letterSpacing: -0.1 }}>
              Extracting text so we can compare it to the job posting.
            </p>
          </div>
        </div>
        <div style={{ marginBottom: 12 }}>
          {stepRow("Open and read your file", 0, false)}
          {stepRow("Extract sections and bullets", 1, false)}
          {stepRow("Prepare for tailoring", 2, true)}
        </div>
        <div
          className="rb-upload-loader-skeleton"
          aria-hidden
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 6,
            marginBottom: 12,
            padding: "10px 12px",
            borderRadius: 8,
            background: "var(--surface2)",
            border: "1px solid var(--border)",
          }}
        >
          <div className="rb-upload-skel-line" style={{ width: "42%", height: 7 }} />
          <div className="rb-upload-skel-line" style={{ width: "88%", height: 6 }} />
          <div className="rb-upload-skel-line" style={{ width: "76%", height: 6 }} />
          <div className="rb-upload-skel-line" style={{ width: "64%", height: 6 }} />
        </div>
        <div
          key={tip}
          className="fade-in"
          style={{
            fontSize: 12,
            color: "var(--accent)",
            fontWeight: 500,
            lineHeight: 1.5,
            letterSpacing: -0.12,
            padding: "10px 12px",
            borderRadius: 8,
            background: "var(--accent-bg)",
            border: "1px solid color-mix(in srgb, var(--accent) 18%, transparent)",
          }}
        >
          <span style={{ fontWeight: 700, marginRight: 6 }}>Tip:</span>
          {tip}
        </div>
      </div>
    </div>
  );
}

/** Full-width loader while generate-stream runs (tailor / template compile). */
function BuilderGeneratePdfLoader({
  statusMsg,
  tipIdx,
  stepsDone,
  reusingSuggestResearch,
  studioHandoff = false,
  acceptedCount = 0,
}: {
  statusMsg: string;
  tipIdx: number;
  stepsDone: number;
  reusingSuggestResearch: boolean;
  studioHandoff?: boolean;
  acceptedCount?: number;
}) {
  const tip = GENERATE_LOADER_TIPS[tipIdx % GENERATE_LOADER_TIPS.length];
  const stepRow = (label: string, stepIndex: number, isLast: boolean) => {
    const done = stepsDone > stepIndex;
    const active = stepsDone === stepIndex;
    return (
      <div
        key={label}
        className="rb-suggest-loader-step"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "8px 0",
          borderBottom: isLast ? "none" : "1px solid var(--border)",
          color: done ? "var(--text)" : active ? "var(--text)" : "var(--dim)",
        }}
      >
        <span style={{ width: 22, height: 22, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
          {done ? (
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
              <circle cx="10" cy="10" r="9" fill="rgba(52,211,153,0.2)" stroke="rgb(34,197,94)" strokeWidth="1.5" />
              <path d="M6 10l2.5 2.5L14 7" stroke="rgb(22,101,52)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : active ? (
            <Spinner size={18} />
          ) : (
            <span style={{
              width: 18, height: 18, borderRadius: "50%",
              border: "2px solid var(--border)",
              background: "var(--surface2)",
            }} aria-hidden />
          )}
        </span>
        <span style={{ fontSize: 13, fontWeight: active || done ? 600 : 500, letterSpacing: -0.2, flex: 1 }}>
          {label}
        </span>
      </div>
    );
  };

  const title = studioHandoff ? "Compiling your résumé PDF" : "Building your tailored résumé";
  const subtitle = studioHandoff
    ? "Applying your template layout and typography — no job tailoring on this path."
    : reusingSuggestResearch
      ? "Using research from Get suggestions — no second live web search during this step."
      : acceptedCount > 0
        ? `Applying ${acceptedCount} accepted edit${acceptedCount > 1 ? "s" : ""}, then compiling PDF and match score.`
        : "Tailoring to the job from your profile, then compiling PDF and match score.";

  return (
    <div
      className="fade-in rb-suggest-loader-card"
      role="status"
      aria-live="polite"
      aria-busy="true"
      style={{
        position: "relative",
        marginBottom: 24,
        borderRadius: 16,
        border: "1px solid var(--border)",
        background: "var(--surface)",
        boxShadow: "var(--shadow-card)",
        overflow: "hidden",
      }}
    >
      <div className="rb-suggest-loader-topshine" aria-hidden />
      <div style={{ padding: "18px 20px 16px" }}>
        <div style={{ fontSize: 16, fontWeight: 700, letterSpacing: -0.45, color: "var(--text)", marginBottom: 4 }}>
          {title}
        </div>
        <p style={{ margin: "0 0 14px", fontSize: 13, color: "var(--muted)", lineHeight: 1.5, letterSpacing: -0.1 }}>
          {subtitle}
        </p>
        <div style={{ marginBottom: 14 }}>
          {stepRow(studioHandoff ? "Load profile into template" : "Tailor content to job posting", 0, false)}
          {stepRow(acceptedCount > 0 && !studioHandoff ? "Apply accepted edits" : "Apply template & ATS layout", 1, false)}
          {stepRow("Compile PDF on server", 2, false)}
          {stepRow("Score match & save", 3, true)}
        </div>
        {statusMsg.trim() ? (
          <div
            style={{
              fontSize: 11,
              color: "var(--muted)",
              lineHeight: 1.45,
              marginBottom: 12,
              padding: "8px 12px",
              borderRadius: 8,
              background: "var(--surface2)",
              border: "1px solid var(--border)",
              fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
              wordBreak: "break-word",
            }}
          >
            {statusMsg}
          </div>
        ) : null}
        <div
          key={tipIdx}
          className="fade-in"
          style={{
            fontSize: 13,
            color: "var(--accent)",
            fontWeight: 500,
            lineHeight: 1.5,
            letterSpacing: -0.12,
            padding: "10px 12px",
            borderRadius: 8,
            background: "var(--accent-bg)",
            border: "1px solid color-mix(in srgb, var(--accent) 18%, transparent)",
          }}
        >
          <span style={{ fontWeight: 700, marginRight: 6 }}>Working:</span>
          {tip}
        </div>
        <p style={{ margin: "12px 0 0", fontSize: 11, color: "var(--dim)", lineHeight: 1.45 }}>
          This usually takes about a minute — keep this tab open.
        </p>
      </div>
    </div>
  );
}

/** Full-width analysis loader: shimmer card + phased steps + rotating tips (tailor flow). */
function BuilderSuggestAnalysisLoader({
  stepsDone,
  tipIdx,
  coachStreamText,
}: {
  stepsDone: number;
  tipIdx: number;
  coachStreamText?: string;
}) {
  const tip = SUGGEST_LOADER_TIPS[tipIdx % SUGGEST_LOADER_TIPS.length];
  const stepRow = (label: string, stepIndex: number, isLast: boolean) => {
    const done = stepsDone > stepIndex;
    const active = stepsDone === stepIndex;
    return (
      <div
        key={label}
        className="rb-suggest-loader-step"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "8px 0",
          borderBottom: isLast ? "none" : "1px solid var(--border)",
          color: done ? "var(--text)" : active ? "var(--text)" : "var(--dim)",
        }}
      >
        <span style={{ width: 22, height: 22, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
          {done ? (
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
              <circle cx="10" cy="10" r="9" fill="rgba(52,211,153,0.2)" stroke="rgb(34,197,94)" strokeWidth="1.5" />
              <path d="M6 10l2.5 2.5L14 7" stroke="rgb(22,101,52)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : active ? (
            <Spinner size={18} />
          ) : (
            <span style={{
              width: 18, height: 18, borderRadius: "50%",
              border: "2px solid var(--border)",
              background: "var(--surface2)",
            }} aria-hidden />
          )}
        </span>
        <span style={{ fontSize: 13, fontWeight: active || done ? 600 : 500, letterSpacing: -0.2, flex: 1 }}>
          {label}
        </span>
      </div>
    );
  };

  return (
    <div
      className="fade-in rb-suggest-loader-card"
      role="status"
      aria-live="polite"
      aria-busy="true"
      style={{
        position: "relative",
        marginBottom: 16,
        borderRadius: 16,
        border: "1px solid var(--border)",
        background: "var(--surface)",
        boxShadow: "var(--shadow-card)",
        overflow: "hidden",
      }}
    >
      <div className="rb-suggest-loader-topshine" aria-hidden />
      <div style={{ padding: "18px 20px 16px" }}>
        <div style={{ fontSize: 16, fontWeight: 700, letterSpacing: -0.45, color: "var(--text)", marginBottom: 4 }}>
          Comparing your résumé to this role
        </div>
        <p style={{ margin: "0 0 14px", fontSize: 13, color: "var(--muted)", lineHeight: 1.5, letterSpacing: -0.1 }}>
          Reading your résumé and the job posting.
        </p>
        <div style={{ marginBottom: 14 }}>
          {stepRow("Read your résumé text", 0, false)}
          {stepRow("Read the job posting", 1, false)}
          {stepRow("Live web research on the role", 2, false)}
          {stepRow("Build tailored suggestions", 3, true)}
        </div>
        <div
          key={tipIdx}
          className="fade-in"
          style={{
            fontSize: 13,
            color: "var(--accent)",
            fontWeight: 500,
            lineHeight: 1.5,
            letterSpacing: -0.15,
            padding: "12px 14px",
            borderRadius: 10,
            background: "var(--accent-bg)",
            border: "1px solid color-mix(in srgb, var(--accent) 18%, transparent)",
          }}
        >
          {tip}
        </div>
        {coachStreamText && coachStreamText.trim().length > 0 && (
          <div style={{ marginTop: 14 }}>
            <div
              style={{
                fontSize: 10,
                fontWeight: 600,
                color: "var(--dim)",
                letterSpacing: 0.04,
                textTransform: "uppercase",
                marginBottom: 6,
              }}
            >
              Coach response (live)
            </div>
            <pre
              className="fade-in"
              style={{
                margin: 0,
                maxHeight: 200,
                overflow: "auto",
                padding: "10px 12px",
                borderRadius: 10,
                background: "var(--surface3)",
                border: "1px solid var(--border)",
                fontSize: 11,
                lineHeight: 1.45,
                letterSpacing: -0.05,
                color: "var(--text)",
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
                fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
              }}
            >
              {coachStreamText}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}

function Spinner({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 18 18"
      fill="none"
      style={{ animation: "spin 0.8s linear infinite", flexShrink: 0 }}
      aria-hidden
    >
      <circle cx="9" cy="9" r="7" stroke="var(--border)" strokeWidth="2.5" />
      <path d="M9 2a7 7 0 017 7" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

// ─── Generate overlay — blurs the page + shows a centred loading card ─────────

const GENERATE_TIPS = [
  "Analysing the job description against your experience…",
  "Tailoring bullet points to match key requirements…",
  "Weaving in JD keywords without changing your facts…",
  "Optimising ATS keyword density…",
  "Scoring your resume against the role criteria…",
  "Compiling your tailored PDF via LaTeX…",
  "Running final quality checks…",
  "Almost done — polishing the output…",
];

const SUGGEST_TIPS = [
  "Reading the job description carefully…",
  "Identifying gaps between your resume and the role…",
  "Generating targeted bullet rewrites…",
  "Grouping improvements by category…",
  "Crafting interview coaching tips…",
  "Predicting likely interview questions for this role…",
  "Scoring keyword coverage against the JD…",
  "Finalising your personalised suggestions…",
];

function GenerateOverlay({ mode = "generate" }: { mode?: "generate" | "suggest" }) {
  const tips = mode === "suggest" ? SUGGEST_TIPS : GENERATE_TIPS;
  const title = mode === "suggest" ? "Analysing your résumé…" : "Building your résumé…";
  // Random-order 5s rotation (founder-directed 2026-08-15), index-based
  // because the dot pager below needs the position, not just the text.
  const [nextTip] = useState(() => createTipRotation(tips.length));
  const [tipIdx, setTipIdx] = useState(() => nextTip());
  const [visible, setVisible] = useState(false);

  // Fade in after 1 frame so the transition is smooth
  useEffect(() => {
    const id = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    const id = setInterval(() => setTipIdx(nextTip()), LOADER_TIP_INTERVAL_MS);
    return () => clearInterval(id);
  }, [nextTip]);

  return (
    <div
      aria-hidden
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backdropFilter: "blur(6px)",
        WebkitBackdropFilter: "blur(6px)",
        background: "rgba(var(--bg-rgb, 15,15,20), 0.55)",
        opacity: visible ? 1 : 0,
        transition: "opacity 0.3s ease",
        pointerEvents: "all",
      }}
    >
      {/* Loading card */}
      <div
        style={{
          background: "var(--surface)",
          border: "1px solid var(--border)",
          borderRadius: 18,
          padding: "36px 40px",
          maxWidth: 380,
          width: "90%",
          textAlign: "center",
          boxShadow: "0 24px 64px rgba(0,0,0,0.45)",
        }}
      >
        {/* Animated rings */}
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 24 }}>
          <div style={{ position: "relative", width: 56, height: 56 }}>
            {/* Outer ring */}
            <svg width="56" height="56" viewBox="0 0 56 56" fill="none" style={{ position: "absolute", inset: 0, animation: "spin 1.4s linear infinite" }} aria-hidden>
              <circle cx="28" cy="28" r="24" stroke="rgba(59,130,246,0.15)" strokeWidth="3" />
              <path d="M28 4a24 24 0 0124 24" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" />
            </svg>
            {/* Inner ring */}
            <svg width="36" height="36" viewBox="0 0 36 36" fill="none" style={{ position: "absolute", inset: 10, animation: "spin 0.9s linear infinite reverse" }} aria-hidden>
              <circle cx="18" cy="18" r="14" stroke="rgba(59,130,246,0.1)" strokeWidth="2.5" />
              <path d="M18 4a14 14 0 0114 14" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" opacity="0.6" />
            </svg>
            {/* Centre dot */}
            <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <div style={{ width: 10, height: 10, borderRadius: "50%", background: "var(--accent)", animation: "pulse-cta 1.4s ease-in-out infinite" }} />
            </div>
          </div>
        </div>

        <div style={{ fontSize: 16, fontWeight: 700, color: "var(--text)", marginBottom: 10, letterSpacing: -0.3 }}>
          {title}
        </div>

        {/* Cycling tip */}
        <div
          key={tipIdx}
          style={{
            fontSize: 13,
            color: "var(--muted)",
            lineHeight: 1.55,
            minHeight: 40,
            animation: "fadeSlideIn 0.35s ease",
          }}
        >
          {tips[tipIdx]}
        </div>

        {/* Progress dots */}
        <div style={{ display: "flex", justifyContent: "center", gap: 6, marginTop: 20 }}>
          {tips.slice(0, 5).map((_, i) => (
            <div
              key={i}
              style={{
                width: i === tipIdx % 5 ? 20 : 6,
                height: 6,
                borderRadius: 3,
                background: i === tipIdx % 5 ? "var(--accent)" : "rgba(148,163,184,0.25)",
                transition: "width 0.3s ease, background 0.3s ease",
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

/** White spinner — for use on blue/accent backgrounds (buttons). */
function SpinnerWhite({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 18 18"
      fill="none"
      style={{ animation: "spin 0.8s linear infinite", flexShrink: 0 }}
      aria-hidden
    >
      <circle cx="9" cy="9" r="7" stroke="rgba(255,255,255,0.3)" strokeWidth="2.5" />
      <path d="M9 2a7 7 0 017 7" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}
