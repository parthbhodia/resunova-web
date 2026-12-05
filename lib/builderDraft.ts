/**
 * Browser draft for the résumé builder.
 *
 * One localStorage record, shared by the page and the open-job store, so a
 * tab switch does not invent a second key. The record expires after a week.
 * Writes return false when the browser refuses them (private mode, quota)
 * instead of throwing into the click handler.
 */

export const BUILDER_DRAFT_KEY = "rn_builder_draft";
export const BUILDER_DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function loadBuilderDraft(): Record<string, unknown> {
  try {
    if (typeof localStorage === "undefined") return {};
    const raw = localStorage.getItem(BUILDER_DRAFT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (typeof parsed._ts === "number" && Date.now() - parsed._ts > BUILDER_DRAFT_TTL_MS) {
      localStorage.removeItem(BUILDER_DRAFT_KEY);
      return {};
    }
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function patchBuilderDraft(patch: Record<string, unknown>): boolean {
  try {
    if (typeof localStorage === "undefined") return false;
    const prev = loadBuilderDraft();
    localStorage.setItem(
      BUILDER_DRAFT_KEY,
      JSON.stringify({ ...prev, ...patch, _ts: Date.now() }),
    );
    return true;
  } catch {
    return false;
  }
}

export function clearBuilderDraft(): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.removeItem(BUILDER_DRAFT_KEY);
  } catch {
    /* private mode */
  }
}

/**
 * The draft as THIS browser tab should start with it.
 *
 * Founder, 2026-12-05: "when i do new tab it should forget the old jd
 * posting". The draft lives in localStorage, which every tab shares, so a new
 * tab reopened the last posting with its score, its queue and its edits. The
 * first time Tailor opens in a tab (no marker in sessionStorage, which is per
 * tab) the posting and everything worked out from it is dropped; the résumé
 * the person uploaded is kept, so they do not have to upload it again. A
 * reload of the same tab keeps the marker and keeps everything.
 */
export const BUILDER_TAB_MARKER = "rn_builder_tab";

/** Keys that belong to the posting, not to the résumé. */
const POSTING_KEYS = ["company", "role", "jd", "jobUrl", "tailorJobs", "activeTailorJobId"] as const;
/** The parts of the saved session that are the résumé itself. */
const RESUME_SESSION_KEYS = [
  "v", "candidateProfile", "uploadedFileName", "uploadedPdfDataUrl", "structuredUpload", "baseFolder",
] as const;

export function startsNewTab(): boolean {
  try {
    if (typeof sessionStorage === "undefined") return false;
    if (sessionStorage.getItem(BUILDER_TAB_MARKER)) return false;
    sessionStorage.setItem(BUILDER_TAB_MARKER, "1");
    return true;
  } catch {
    return false;
  }
}

/** `draft` with the posting and its work removed and the résumé kept. */
export function withoutPosting(draft: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...draft };
  for (const key of POSTING_KEYS) delete out[key];
  const session = out.builderSession;
  if (session && typeof session === "object") {
    const kept: Record<string, unknown> = {};
    for (const key of RESUME_SESSION_KEYS) {
      if (key in (session as Record<string, unknown>)) kept[key] = (session as Record<string, unknown>)[key];
    }
    out.builderSession = kept;
  }
  return out;
}

export function loadBuilderDraftForTab(): Record<string, unknown> {
  const draft = loadBuilderDraft();
  if (!startsNewTab()) return draft;
  const fresh = withoutPosting(draft);
  try {
    if (typeof localStorage !== "undefined" && Object.keys(draft).length) {
      localStorage.setItem(BUILDER_DRAFT_KEY, JSON.stringify({ ...fresh, _ts: Date.now() }));
    }
  } catch {
    /* private mode: the tab still starts fresh, it just is not saved */
  }
  return fresh;
}
