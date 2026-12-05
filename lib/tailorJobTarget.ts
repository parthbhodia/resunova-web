/**
 * One open tailor job: the posting, its match, and the edits accepted for it.
 *
 * The résumé stays on the page. A tab is one of these records. Pure helpers
 * live here so the store and the page share one meaning of "empty", "full",
 * and "the same posting".
 *
 * Résumé text: the page holds a shared base (the upload, as the person wrote
 * it) and shows the active tab's copy of it. A tab that tailors the document
 * -- the generated doc from `structured_doc`, a skill, a bullet added from a
 * gap fix or the preview, a Phase-2 line edit -- keeps that copy in
 * `tailoredResume`. A tab that has not touched the document stores null and
 * reads the base. Facts about the person (a new upload, an education entry)
 * go to the base and, for education, into every open tab's copy.
 */

import type { AddressedGapAction, GenerationResult, RatingsData } from "@/lib/types";
import type { StructuredResume } from "@/store/resumeAnalyzeStore";
import type { LiveBulletItem } from "@/lib/resumeBulletMatch";
import {
  emptySuggestionsSnapshot,
  type SuggestionsSnapshot,
} from "@/lib/suggestionsSnapshot";

/** How many postings stay open on the tailor page. Older ones stay in History. */
export const MAX_OPEN_TAILOR_JOBS = 5;

export type TailorJobWork = {
  company: string;
  role: string;
  jd: string;
  jobUrl: string;
  result: GenerationResult | null;
  preview: string;
  jdKeywords: string[];
  analyzeError: string | null;
  error: string | null;
  requirementConcepts: readonly unknown[];
  tailorBulletAnalysis: LiveBulletItem[];
  tailorLineOverrides: Record<number, string>;
  /** Stored as an array so the snapshot can sit in memory and in the draft. */
  tailorAppliedBulletIndices: number[];
  appliedPillPairs: Array<{ original: string; applied: string }>;
  tailorFieldOverrides: Record<string, string>;
  tailorHeadlineOverride: string;
  tailorRewriteEdits: Record<number, string>;
  addressedGaps: string[];
  addressedGapActions: AddressedGapAction[];
  scoreStale: boolean;
  suggestions: SuggestionsSnapshot;
  suggestResearchDigest: string;
  suggestResearchQueries: string[];
  suggestResearchSources: { title: string | null; url: string }[];
  /** Results-panel section. Kept as a string so this module does not import the view. */
  resultsActiveTab: string;
  bulletEdits: Array<[number, string]>;
  /** This tab's copy of the résumé, once it differs from the shared base. */
  tailoredResume: TailorResumeDoc | null;
};

/** The two page fields that together are "the résumé". */
export type TailorResumeDoc = {
  candidateProfile: string | null;
  structuredUpload: { profile: string; structured: StructuredResume } | null;
};

/**
 * What the leaving tab should keep. Null when the page still shows the base.
 *
 * The text is compared by value and the structured doc by reference: a line
 * edit changes only the text, and every structured write makes a new object.
 */
export function tailorResumeLayer(
  live: TailorResumeDoc,
  base: TailorResumeDoc,
): TailorResumeDoc | null {
  if (
    (live.candidateProfile ?? null) === (base.candidateProfile ?? null)
    && live.structuredUpload === base.structuredUpload
  ) {
    return null;
  }
  return { candidateProfile: live.candidateProfile, structuredUpload: live.structuredUpload };
}

/** The résumé a tab shows: its own copy, or the base. */
export function tailorResumeForJob(
  work: Pick<TailorJobWork, "tailoredResume">,
  base: TailorResumeDoc,
): TailorResumeDoc {
  return work.tailoredResume ?? base;
}

/**
 * The generated document (`structured_doc`) as that tab's copy. It is
 * already tailored to the tab's posting, so it never goes to the base. The
 * text the request was sent with stays as the flat profile.
 */
export function tailorResumeFromGenerated(
  profileAtRequest: string | null,
  structured: StructuredResume,
): TailorResumeDoc {
  return {
    candidateProfile: profileAtRequest,
    structuredUpload: { profile: (profileAtRequest ?? "").trim(), structured },
  };
}

export function parseTailorResumeDoc(raw: unknown): TailorResumeDoc | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const candidateProfile = typeof row.candidateProfile === "string" ? row.candidateProfile : null;
  const up = row.structuredUpload as Record<string, unknown> | null | undefined;
  const structuredUpload =
    up && typeof up === "object" && typeof up.profile === "string" && up.structured && typeof up.structured === "object"
      ? { profile: up.profile, structured: up.structured as StructuredResume }
      : null;
  if (candidateProfile === null && structuredUpload === null) return null;
  return { candidateProfile, structuredUpload };
}

export type TailorJobTarget = {
  id: string;
  /** Library folder for this posting, once a match has been saved. */
  savedFolder: string | null;
  /** Last known match score, including a History row that has no ratings payload. */
  score: number | null;
  work: TailorJobWork;
};

export type TailorJobFields = Omit<TailorJobWork, "suggestions">;

export function emptyGenerationResult(): GenerationResult {
  return {
    folder: null,
    baseFolder: null,
    baseLoaded: null,
    texPath: null,
    pdfUrl: null,
    ratings: null,
    diff: [],
    adds: 0,
    removes: 0,
    rationales: [],
    sources: [],
    latexPreview: "",
    status: "",
  };
}

export function emptyTailorJobWork(): TailorJobWork {
  return {
    company: "",
    role: "",
    jd: "",
    jobUrl: "",
    result: null,
    preview: "",
    jdKeywords: [],
    analyzeError: null,
    error: null,
    requirementConcepts: [],
    tailorBulletAnalysis: [],
    tailorLineOverrides: {},
    tailorAppliedBulletIndices: [],
    appliedPillPairs: [],
    tailorFieldOverrides: {},
    tailorHeadlineOverride: "",
    tailorRewriteEdits: {},
    addressedGaps: [],
    addressedGapActions: [],
    scoreStale: false,
    suggestions: emptySuggestionsSnapshot(),
    suggestResearchDigest: "",
    suggestResearchQueries: [],
    suggestResearchSources: [],
    resultsActiveTab: "overall",
    bulletEdits: [],
    tailoredResume: null,
  };
}

export function newTailorJobId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `job_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function tailorJobScore(ratings: RatingsData | null | undefined): number | null {
  if (!ratings) return null;
  const n = ratings.overall_score ?? ratings.match_score;
  return typeof n === "number" && Number.isFinite(n) ? Math.round(n) : null;
}

export function tailorJobLabel(
  company: string,
  role: string,
  extra?: { profileTitle?: string; postingTitle?: string },
): string {
  const named = (value: string | undefined) => {
    const text = (value ?? "").trim();
    return text.length > 0 && text !== "—" ? text : "";
  };
  const c = named(company);
  const r = named(role) || named(extra?.profileTitle) || named(extra?.postingTitle);
  if (c && r) return `${c} · ${r}`;
  if (r) return r;
  if (c) return c;
  return "New job";
}

export function tailorJobIsEmpty(job: Pick<TailorJobTarget, "savedFolder" | "work">): boolean {
  return !job.savedFolder && !job.work.jd.trim() && !job.work.result?.ratings;
}

export function createTailorJob(partial?: {
  id?: string;
  savedFolder?: string | null;
  score?: number | null;
  work?: Partial<TailorJobWork>;
}): TailorJobTarget {
  const work = { ...emptyTailorJobWork(), ...partial?.work };
  const savedFolder = partial?.savedFolder ?? work.result?.folder ?? null;
  const score = partial?.score ?? tailorJobScore(work.result?.ratings);
  return {
    id: partial?.id ?? newTailorJobId(),
    savedFolder,
    score,
    work,
  };
}

export function withTailorJobWork(
  job: TailorJobTarget,
  partial: Partial<TailorJobWork>,
): TailorJobTarget {
  const work = { ...job.work, ...partial };
  let { score, savedFolder } = job;
  if ("result" in partial) {
    const fromRatings = tailorJobScore(partial.result?.ratings);
    if (fromRatings != null) score = fromRatings;
    if (partial.result?.folder) savedFolder = partial.result.folder;
  }
  return { ...job, work, score, savedFolder };
}

/** Same saved match, or the same pasted posting. */
export function findOpenTailorJob(
  jobs: readonly TailorJobTarget[],
  needle: { savedFolder?: string | null; company?: string; role?: string; jd?: string },
): TailorJobTarget | null {
  const folder = needle.savedFolder?.trim();
  if (folder) {
    const byFolder = jobs.find((job) => job.savedFolder === folder);
    if (byFolder) return byFolder;
  }
  const jd = needle.jd?.trim() ?? "";
  if (!jd) return null;
  const company = (needle.company ?? "").trim();
  const role = (needle.role ?? "").trim();
  return (
    jobs.find((job) => {
      if (job.work.jd.trim() !== jd) return false;
      if (company && job.work.company.trim() !== company) return false;
      if (role && job.work.role.trim() !== role) return false;
      return true;
    }) ?? null
  );
}

export type PersistedTailorJob = {
  id: string;
  savedFolder: string | null;
  score: number | null;
  company: string;
  role: string;
  jd: string;
  jobUrl: string;
  result: GenerationResult | null;
  /** Absent in drafts written before tabs kept their own résumé: reads as the base. */
  tailoredResume?: TailorResumeDoc | null;
};

export function persistTailorJob(job: TailorJobTarget): PersistedTailorJob {
  const result = job.work.result ? { ...job.work.result, latexPreview: "" } : null;
  return {
    id: job.id,
    savedFolder: job.savedFolder,
    score: job.score,
    company: job.work.company,
    role: job.work.role,
    jd: job.work.jd,
    jobUrl: job.work.jobUrl,
    result,
    tailoredResume: job.work.tailoredResume,
  };
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

export function tailorJobFromPersisted(raw: unknown): TailorJobTarget | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const id = asString(row.id).trim();
  if (!id) return null;
  const result =
    row.result && typeof row.result === "object"
      ? ({ ...emptyGenerationResult(), ...(row.result as GenerationResult), latexPreview: "" } as GenerationResult)
      : null;
  return createTailorJob({
    id,
    savedFolder: asString(row.savedFolder).trim() || result?.folder || null,
    score: typeof row.score === "number" && Number.isFinite(row.score) ? Math.round(row.score) : tailorJobScore(result?.ratings),
    work: {
      company: asString(row.company),
      role: asString(row.role),
      jd: asString(row.jd),
      jobUrl: asString(row.jobUrl),
      result,
      tailoredResume: parseTailorResumeDoc(row.tailoredResume),
    },
  });
}

export function parsePersistedTailorJobs(raw: unknown): TailorJobTarget[] {
  if (!Array.isArray(raw)) return [];
  const jobs: TailorJobTarget[] = [];
  for (const row of raw) {
    const job = tailorJobFromPersisted(row);
    if (!job) continue;
    if (jobs.some((existing) => existing.id === job.id)) continue;
    jobs.push(job);
    if (jobs.length >= MAX_OPEN_TAILOR_JOBS) break;
  }
  return jobs;
}
