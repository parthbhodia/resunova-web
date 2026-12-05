"use client";

import { create } from "zustand";
// Value import here + `import type` back from the lib — no runtime cycle.
import { applyBulletOpToStructured, remapOverlayPaths, type StructuredBulletOp } from "@/lib/structuredBulletOps";
import { repairGluedRole } from "@/lib/gluedHeader";

// ─── Types ────────────────────────────────────────────────────────────────────

/** Mirrors API bullet row — kept stable for PDF line matching. */
export interface AnalyzeBulletSnapshot {
  originalBullet: string;
  score: number;
  issues: string[];
  improvedBullet: string;
}

export type AnnotationTone = "weak" | "fair" | "strong";

/** Structured resume model returned by the backend's _llm_extract(). */
export interface StructuredResumeExperience {
  company: string;
  role: string;
  dates: string;
  location: string;
  bullets: string[];
}

export interface StructuredResumeEducation {
  institution: string;
  degree: string;
  dates: string;
  location: string;
  bullets: string[];
}

export interface StructuredResumeProject {
  name: string;
  tech: string;
  bullets: string[];
}

export interface StructuredResumeSkill {
  category: string;
  items: string[];
}

export interface StructuredResumeExtraSection {
  title: string;
  lines: string[];
}

export interface StructuredResume {
  full_name: string;
  headline: string;
  location: string;
  email: string;
  phone: string;
  linkedin: string;
  github: string;
  /** Portfolio or personal site, when the résumé lists one. */
  portfolio?: string;
  /** Header facts with no field of their own, as written on the résumé
   *  (work authorization, availability, ...). */
  header_notes?: string[];
  summary: string;
  skills: StructuredResumeSkill[];
  experience: StructuredResumeExperience[];
  education: StructuredResumeEducation[];
  projects: StructuredResumeProject[];
  extra_sections: StructuredResumeExtraSection[];
  section_order?: string[];
}

/** Maps flat bulletAnalysis[flatIdx] → position in structuredResume.experience. */
export interface BulletMapEntry {
  experienceIdx: number;
  bulletIdx: number;
}

/** Coerce a backend structured payload into a fully-populated StructuredResume.
 *  Legacy / partial payloads may omit education/projects/section_order — default
 *  them to [] so consumers never have to null-check those arrays. */
export function normalizeStructuredResume(
  s: StructuredResume | null | undefined,
): StructuredResume | null {
  if (!s) return null;
  return {
    full_name: s.full_name ?? "",
    headline: s.headline ?? "",
    location: s.location ?? "",
    email: s.email ?? "",
    phone: s.phone ?? "",
    linkedin: s.linkedin ?? "",
    github: s.github ?? "",
    portfolio: typeof s.portfolio === "string" ? s.portfolio : "",
    header_notes: Array.isArray(s.header_notes)
      ? s.header_notes.filter((x): x is string => typeof x === "string" && x.trim() !== "")
      : [],
    summary: s.summary ?? "",
    skills: Array.isArray(s.skills) ? s.skills : [],
    // A title saved with its company and dates glued on is repaired here,
    // so a résumé the old editor damaged loads clean. See lib/gluedHeader.ts.
    experience: Array.isArray(s.experience) ? s.experience.map(repairGluedRole) : [],
    education: Array.isArray(s.education) ? s.education : [],
    projects: Array.isArray(s.projects) ? s.projects : [],
    extra_sections: Array.isArray(s.extra_sections) ? s.extra_sections : [],
    section_order: Array.isArray(s.section_order) ? s.section_order : undefined,
  };
}

export interface ResumeAnalyzeHydratePayload {
  extractedText?: string | null;
  bulletAnalysis: AnalyzeBulletSnapshot[];
  resumeHeader?: string[];
  structuredResume?: StructuredResume | null;
  bulletMap?: BulletMapEntry[];
}

// ─── LocalStorage persistence ─────────────────────────────────────────────────

const LS_PREFIX = "rn_az_edit_v2_";

interface PersistedEdits {
  version: 2;
  lineOverrides: Record<string, string>;
  rewriteEdits: Record<string, string>;
  acceptedBullets: Record<string, "ai" | "custom">;
  summaryOverride?: string;
  fieldOverrides?: Record<string, string>;
  /** Bullets the user hid, keyed by stable structured path (e.g. "exp.0.bullets.2"). */
  hiddenPaths?: Record<string, true>;
  /** Figures a rewrite wrote that the person has not confirmed, by bullet index. */
  estimatedFigures?: Record<string, string[]>;
  savedAt: string;
}

function lsKey(id: string) { return `${LS_PREFIX}${id}`; }

function loadPersistedEdits(id: string): PersistedEdits | null {
  if (typeof window === "undefined" || !id) return null;
  try {
    const raw = localStorage.getItem(lsKey(id));
    if (!raw) return null;
    const p = JSON.parse(raw) as PersistedEdits;
    return p?.version === 2 ? p : null;
  } catch { return null; }
}

/**
 * Has this browser kept any applied edits for this analysis? Cheap: reads
 * localStorage only, no hydration. The Library uses it to offer the fixed
 * résumé's PDF instead of the original upload.
 */
export function hasPersistedEdits(id: string): boolean {
  const p = loadPersistedEdits(id);
  if (!p) return false;
  const any = (rec: Record<string, unknown> | undefined) => !!rec && Object.keys(rec).length > 0;
  return (
    any(p.lineOverrides) || any(p.rewriteEdits) || any(p.acceptedBullets)
    || any(p.fieldOverrides) || any(p.hiddenPaths) || !!(p.summaryOverride && p.summaryOverride.trim())
  );
}

function savePersistedEdits(
  id: string,
  lineOverrides: Record<number, string>,
  rewriteEdits: Record<number, string>,
  acceptedBullets: Record<number, "ai" | "custom">,
  summaryOverride: string,
  fieldOverrides: Record<string, string>,
  hiddenPaths: Record<string, true>,
  estimatedFigures: Record<number, string[]>,
) {
  if (typeof window === "undefined" || !id) return;
  const clean = <T>(rec: Record<number, T>): Record<string, T> => {
    const out: Record<string, T> = {};
    for (const [k, v] of Object.entries(rec)) if (v !== undefined) out[k] = v;
    return out;
  };
  try {
    localStorage.setItem(lsKey(id), JSON.stringify({
      version: 2,
      lineOverrides: clean(lineOverrides),
      rewriteEdits: clean(rewriteEdits),
      acceptedBullets: clean(acceptedBullets),
      summaryOverride: summaryOverride || undefined,
      fieldOverrides: Object.keys(fieldOverrides).length ? fieldOverrides : undefined,
      hiddenPaths: Object.keys(hiddenPaths).length ? hiddenPaths : undefined,
      estimatedFigures: Object.keys(estimatedFigures).length ? clean(estimatedFigures) : undefined,
      savedAt: new Date().toISOString(),
    } satisfies PersistedEdits));
  } catch { /* quota */ }
}

function clearPersistedEdits(id: string) {
  if (typeof window === "undefined" || !id) return;
  try { localStorage.removeItem(lsKey(id)); } catch { /* ignore */ }
}

function migratePersistedEdits(oldId: string, newId: string) {
  if (typeof window === "undefined" || !oldId || !newId || oldId === newId) return;
  try {
    const raw = localStorage.getItem(lsKey(oldId));
    if (!raw) return;
    localStorage.setItem(lsKey(newId), raw);
    localStorage.removeItem(lsKey(oldId));
  } catch { /* ignore */ }
}

// ─── Store interface ──────────────────────────────────────────────────────────

export interface ResumeAnalyzeStore {
  // ── Analysis data ──
  extractedText: string;
  resumeHeader: string[];
  analysisBullets: AnalyzeBulletSnapshot[];
  annotationByIndex: Record<number, AnnotationTone>;
  /** Faithfully-extracted structured model (no JD tailoring). Available after analyze-upload. */
  structuredResume: StructuredResume | null;
  /** Maps flat bulletAnalysis index → {experienceIdx, bulletIdx} in structuredResume. */
  bulletMap: BulletMapEntry[];

  // ── Edit state (single source of truth — replaces rewriteEdits useState + analyzeEditDraft.ts) ──
  /** Preview line overrides applied to the resume document. */
  lineOverrides: Record<number, string>;
  /** User's working draft text for each bullet (pre-accept edits). */
  rewriteEdits: Record<number, string>;
  /** Formally accepted bullets: "ai" = accepted AI suggestion, "custom" = user wrote own. */
  acceptedBullets: Record<number, "ai" | "custom">;
  /** Applied rewrite for the professional summary (preview + PDF). "" = keep original. */
  summaryOverride: string;
  /** Inline edits to non-bullet structured fields, keyed by stable path
   *  (e.g. "edu.0.1", "proj.1.head", "skills.2", "extra.0.3"). Applied to the
   *  preview + PDF. Bullets use lineOverrides; the summary uses summaryOverride. */
  fieldOverrides: Record<string, string>;
  /** Bullets hidden from the preview + exports, keyed by stable structured path. */
  hiddenPaths: Record<string, true>;
  /** Figures "Fix all" wrote into a line that its original did not have, by
   *  bullet index: the model's numbers, until the person corrects or confirms
   *  them. Read together with `lineOverrides` (a figure counts only while it is
   *  still in the applied line), so a reverted or rewritten line needs no
   *  clean-up here. */
  estimatedFigures: Record<number, string[]>;

  // ── UI state ──
  pulseBulletIndex: number | null;
  pulseToken: number;

  // ── Analysis actions ──
  hydrateFromAnalysis: (payload: ResumeAnalyzeHydratePayload) => void;
  reset: () => void;

  // ── Edit actions ──
  setLineOverride: (index: number, text: string) => void;
  clearLineOverride: (index: number) => void;
  replaceLineOverrides: (map: Record<number, string>) => void;
  patchRewrite: (index: number, text: string | null) => void;
  acceptBullet: (index: number, text: string, kind: "ai" | "custom") => void;
  unacceptBullet: (index: number) => void;
  /** Add bullets the scan did not list to the end of the list, leaving every
   *  edit in place. Returns the index of the first one added. */
  appendAnalysisBullets: (bullets: AnalyzeBulletSnapshot[]) => number;
  /** Apply several rewrites to the preview at once (one change, one recount),
   *  with the figures the model wrote into each. */
  applyLineFixes: (overrides: Record<number, string>, estimated?: Record<number, string[]>) => void;
  /** The person has checked these figures: one figure of a line, a whole
   *  line, or (no index) every listed line. */
  confirmEstimates: (index?: number, figure?: string) => void;
  /** Apply an edited/AI summary rewrite to the preview (and PDF). */
  setSummaryOverride: (text: string) => void;
  /** Revert the summary to its original text. */
  clearSummaryOverride: () => void;
  /** Apply an inline edit to a structured field by path (preview + PDF). Empty/unchanged text clears it. */
  setFieldOverride: (path: string, text: string) => void;
  /** Revert a single field to its original text. */
  clearFieldOverride: (path: string) => void;
  /** Hide / show a bullet (by structured path) in the preview + exports. */
  toggleBulletHidden: (path: string) => void;
  /** Apply a bullet-level structural op (reorder / add / delete) to the
   *  structured résumé, remapping path-keyed overlays to match. */
  applyBulletOp: (op: StructuredBulletOp) => void;

  // ── Persistence actions ──
  /** Persist current edit state under a draft ID (replaces saveAnalyzeEditDraft). */
  persistEdits: (draftId: string) => void;
  /** Restore persisted edits from localStorage (replaces loadAnalyzeEditDraft). */
  restoreEdits: (draftId: string) => boolean;
  /** Clear persisted edits (replaces clearAnalyzeEditDraft). */
  clearEdits: (draftId: string) => void;
  /** Move persisted draft to a new ID (replaces migrateAnalyzeEditDraft). */
  migrateEdits: (oldId: string, newId: string) => void;

  // ── Focus pulse ──
  pulseBullet: (index: number) => void;
  clearPulse: () => void;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function tierFromScore(score: number): AnnotationTone {
  if (score >= 75) return "strong";
  if (score >= 55) return "fair";
  return "weak";
}

const emptyEdits = () => ({
  lineOverrides: {} as Record<number, string>,
  rewriteEdits: {} as Record<number, string>,
  acceptedBullets: {} as Record<number, "ai" | "custom">,
  summaryOverride: "",
  fieldOverrides: {} as Record<string, string>,
  hiddenPaths: {} as Record<string, true>,
  estimatedFigures: {} as Record<number, string[]>,
});

const initial = () => ({
  extractedText: "",
  resumeHeader: [] as string[],
  analysisBullets: [] as AnalyzeBulletSnapshot[],
  annotationByIndex: {} as Record<number, AnnotationTone>,
  structuredResume: null as StructuredResume | null,
  bulletMap: [] as BulletMapEntry[],
  ...emptyEdits(),
  pulseBulletIndex: null as number | null,
  pulseToken: 0,
});

// ─── Store ────────────────────────────────────────────────────────────────────

export const useResumeAnalyzeStore = create<ResumeAnalyzeStore>((set, get) => ({
  ...initial(),

  hydrateFromAnalysis: (payload) => {
    const bullets = (payload.bulletAnalysis ?? []).map((b) => ({
      ...b,
      issues: Array.isArray(b.issues) ? b.issues : [],
    }));
    const annotationByIndex: Record<number, AnnotationTone> = {};
    bullets.forEach((b, i) => { annotationByIndex[i] = tierFromScore(b.score); });
    set({
      extractedText: (payload.extractedText ?? "").trim().slice(0, 50000),
      resumeHeader: payload.resumeHeader ?? [],
      analysisBullets: bullets,
      annotationByIndex,
      structuredResume: normalizeStructuredResume(payload.structuredResume),
      bulletMap: payload.bulletMap ?? [],
      ...emptyEdits(),
      pulseBulletIndex: null,
      pulseToken: 0,
    });
  },

  reset: () => set(initial()),

  setLineOverride: (index, text) => {
    set((s) => {
      const next = { ...s.lineOverrides };
      if (!text.trim()) delete next[index];
      else next[index] = text;
      return { lineOverrides: next, pulseBulletIndex: index, pulseToken: s.pulseToken + 1 };
    });
  },

  clearLineOverride: (index) => {
    set((s) => {
      const next = { ...s.lineOverrides };
      delete next[index];
      return { lineOverrides: next, pulseBulletIndex: index, pulseToken: s.pulseToken + 1 };
    });
  },

  replaceLineOverrides: (map) => {
    const next: Record<number, string> = {};
    for (const [k, v] of Object.entries(map)) {
      const idx = Number(k);
      if (Number.isFinite(idx) && typeof v === "string" && v.trim()) next[idx] = v;
    }
    set({ lineOverrides: next, pulseBulletIndex: null });
  },

  patchRewrite: (index, text) => {
    set((s) => {
      const next = { ...s.rewriteEdits };
      if (text === null) delete next[index];
      else next[index] = text;
      return { rewriteEdits: next };
    });
  },

  acceptBullet: (index, text, kind) => {
    const t = text.trim();
    if (!t) return;
    set((s) => ({
      lineOverrides: { ...s.lineOverrides, [index]: t },
      rewriteEdits: { ...s.rewriteEdits, [index]: t },
      acceptedBullets: { ...s.acceptedBullets, [index]: kind },
      pulseBulletIndex: index,
      pulseToken: s.pulseToken + 1,
    }));
  },

  appendAnalysisBullets: (bullets) => {
    const start = get().analysisBullets.length;
    if (bullets.length === 0) return start;
    set((s) => {
      const annotationByIndex = { ...s.annotationByIndex };
      bullets.forEach((b, i) => { annotationByIndex[start + i] = tierFromScore(b.score); });
      return {
        analysisBullets: [
          ...s.analysisBullets,
          ...bullets.map((b) => ({ ...b, issues: Array.isArray(b.issues) ? b.issues : [] })),
        ],
        annotationByIndex,
      };
    });
    return start;
  },

  applyLineFixes: (overrides, estimated = {}) => {
    set((s) => {
      const lineOverrides = { ...s.lineOverrides };
      const rewriteEdits = { ...s.rewriteEdits };
      const acceptedBullets = { ...s.acceptedBullets };
      const estimatedFigures = { ...s.estimatedFigures };
      for (const [key, text] of Object.entries(overrides)) {
        const index = Number(key);
        const t = (text ?? "").trim();
        // A fix for a bullet that is not in the list has nowhere to land.
        if (!Number.isFinite(index) || index < 0 || index >= s.analysisBullets.length || !t) continue;
        lineOverrides[index] = t;
        rewriteEdits[index] = t;
        acceptedBullets[index] = "ai";
        // The new rewrite's figures replace whatever was listed for the line
        // before: an earlier rewrite's figures are not in it any more.
        const listed = (estimated[index] ?? []).filter((f) => typeof f === "string" && f.trim());
        if (listed.length > 0) estimatedFigures[index] = listed;
        else delete estimatedFigures[index];
      }
      return { lineOverrides, rewriteEdits, acceptedBullets, estimatedFigures, pulseBulletIndex: null };
    });
  },

  confirmEstimates: (index, figure) => {
    set((s) => {
      if (index === undefined) return { estimatedFigures: {} };
      if (!(index in s.estimatedFigures)) return {};
      const estimatedFigures = { ...s.estimatedFigures };
      const left = figure === undefined ? [] : estimatedFigures[index].filter((f) => f !== figure);
      if (left.length > 0) estimatedFigures[index] = left;
      else delete estimatedFigures[index];
      return { estimatedFigures };
    });
  },

  unacceptBullet: (index) => {
    set((s) => {
      const lo = { ...s.lineOverrides };
      const ab = { ...s.acceptedBullets };
      delete lo[index];
      delete ab[index];
      return { lineOverrides: lo, acceptedBullets: ab, pulseBulletIndex: index, pulseToken: s.pulseToken + 1 };
    });
  },

  setSummaryOverride: (text) => set({ summaryOverride: (text ?? "").trim() }),
  clearSummaryOverride: () => set({ summaryOverride: "" }),

  setFieldOverride: (path, text) => {
    set((s) => {
      const next = { ...s.fieldOverrides };
      const t = (text ?? "").trim();
      if (!t) delete next[path];
      else next[path] = t;
      return { fieldOverrides: next };
    });
  },
  clearFieldOverride: (path) => {
    set((s) => {
      if (!(path in s.fieldOverrides)) return {} as Partial<ResumeAnalyzeStore>;
      const next = { ...s.fieldOverrides };
      delete next[path];
      return { fieldOverrides: next };
    });
  },

  toggleBulletHidden: (path) => {
    set((s) => {
      const next = { ...s.hiddenPaths };
      if (next[path]) delete next[path];
      else next[path] = true;
      return { hiddenPaths: next };
    });
  },

  applyBulletOp: (op) => {
    set((s) => {
      if (!s.structuredResume) return {};
      const next = applyBulletOpToStructured(s.structuredResume, op);
      if (!next) return {};
      return {
        structuredResume: next,
        hiddenPaths: remapOverlayPaths(s.hiddenPaths, op.pathRemap),
        fieldOverrides: remapOverlayPaths(s.fieldOverrides, op.pathRemap),
      };
    });
  },

  persistEdits: (draftId) => {
    const { lineOverrides, rewriteEdits, acceptedBullets, summaryOverride, fieldOverrides, hiddenPaths, estimatedFigures } = get();
    savePersistedEdits(draftId, lineOverrides, rewriteEdits, acceptedBullets, summaryOverride, fieldOverrides, hiddenPaths, estimatedFigures);
  },

  restoreEdits: (draftId) => {
    const saved = loadPersistedEdits(draftId);
    if (!saved) return false;
    // An edit saved for a bullet this analysis does not list (one that
    // "Fix all" added in an earlier sitting) has no bullet to apply to. It is
    // left out, not kept pointing at nothing.
    const listed = get().analysisBullets.length;
    const toNum = (rec: Record<string, string>) => {
      const out: Record<number, string> = {};
      for (const [k, v] of Object.entries(rec)) {
        const n = Number(k);
        if (Number.isFinite(n) && n < listed && typeof v === "string" && v.trim()) out[n] = v;
      }
      return out;
    };
    const ab: Record<number, "ai" | "custom"> = {};
    for (const [k, v] of Object.entries(saved.acceptedBullets ?? {})) {
      const n = Number(k);
      if (Number.isFinite(n) && n < listed && (v === "ai" || v === "custom")) ab[n] = v;
    }
    const fo: Record<string, string> = {};
    for (const [k, v] of Object.entries(saved.fieldOverrides ?? {})) {
      if (typeof v === "string" && v.trim()) fo[k] = v;
    }
    const dp: Record<string, true> = {};
    for (const [k, v] of Object.entries(saved.hiddenPaths ?? {})) {
      if (v === true) dp[k] = true;
    }
    const restoredOverrides = toNum(saved.lineOverrides ?? {});
    // A figure is listed only for a line whose applied edit came back with it.
    const ef: Record<number, string[]> = {};
    for (const [k, v] of Object.entries(saved.estimatedFigures ?? {})) {
      const n = Number(k);
      if (!Number.isFinite(n) || !(n in restoredOverrides) || !Array.isArray(v)) continue;
      const listed = v.filter((f): f is string => typeof f === "string" && f.trim().length > 0);
      if (listed.length > 0) ef[n] = listed;
    }
    set({ lineOverrides: restoredOverrides, rewriteEdits: toNum(saved.rewriteEdits ?? {}), acceptedBullets: ab, summaryOverride: saved.summaryOverride ?? "", fieldOverrides: fo, hiddenPaths: dp, estimatedFigures: ef });
    return true;
  },

  clearEdits: (draftId) => clearPersistedEdits(draftId),

  migrateEdits: (oldId, newId) => migratePersistedEdits(oldId, newId),

  pulseBullet: (index) =>
    set((s) => ({ pulseBulletIndex: index, pulseToken: s.pulseToken + 1 })),

  clearPulse: () => set({ pulseBulletIndex: null }),
}));
