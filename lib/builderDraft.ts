/**
 * Browser draft for the résumé builder, kept per browser tab.
 *
 * Founder, 2026-12-05: "it should know which posting is for which tab, there
 * should be a key value pair for each posting resume and tabs". One shared
 * localStorage record meant two tabs tailoring two postings overwrote each
 * other: tab B's autosave replaced tab A's posting, and reloading tab A showed
 * B's job. Now every tab gets an id (in sessionStorage, which is per tab and
 * survives a reload) and its draft is stored under that id:
 *
 *   rn_builder_drafts = { "<tab id>": { company, role, jd, builderSession, …, _ts } }
 *
 * A reload keeps the tab's id, so it gets its own posting back. A new tab gets
 * a new id and starts from the résumé most recently worked on, without the
 * posting ("when i do new tab it should forget the old jd posting").
 *
 * Entries expire after a week and at most MAX_TAB_DRAFTS are kept, newest
 * first. Writes return false when the browser refuses them (private mode,
 * quota) instead of throwing into the click handler.
 *
 * Known limit: the browser's "Duplicate tab" copies sessionStorage, so a
 * duplicated tab shares its original's draft until one of them is reloaded
 * from a fresh tab.
 */

/** { [tabId]: draft } in localStorage. */
export const BUILDER_DRAFTS_KEY = "rn_builder_drafts";
/** The single shared record used before drafts were kept per tab. Read once, to carry it over. */
export const BUILDER_DRAFT_KEY = "rn_builder_draft";
/** This tab's id, in sessionStorage. */
export const BUILDER_TAB_MARKER = "rn_builder_tab";
/** Value the per-tab marker had before tabs got ids: the tab existed but had no id yet. */
const LEGACY_MARKER = "1";
export const BUILDER_DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const MAX_TAB_DRAFTS = 10;
/** Used when sessionStorage is not available: everything shares one draft, as before. */
const SHARED_ID = "shared";

type Draft = Record<string, unknown>;
type DraftMap = Record<string, Draft>;

/** Keys that belong to the posting, not to the résumé. */
const POSTING_KEYS = ["company", "role", "jd", "jobUrl", "tailorJobs", "activeTailorJobId"] as const;
/** The parts of the saved session that are the résumé itself. */
const RESUME_SESSION_KEYS = [
  "v", "candidateProfile", "uploadedFileName", "uploadedPdfDataUrl", "structuredUpload", "baseFolder",
] as const;

function isObject(v: unknown): v is Draft {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

function stamp(d: Draft): number {
  return typeof d._ts === "number" ? d._ts : 0;
}

function fresh(d: Draft, now: number): boolean {
  return now - stamp(d) <= BUILDER_DRAFT_TTL_MS;
}

function readMap(): DraftMap {
  try {
    if (typeof localStorage === "undefined") return {};
    const raw = localStorage.getItem(BUILDER_DRAFTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!isObject(parsed)) return {};
    const now = Date.now();
    const out: DraftMap = {};
    for (const [id, d] of Object.entries(parsed)) if (isObject(d) && fresh(d, now)) out[id] = d;
    return out;
  } catch {
    return {};
  }
}

/** The newest MAX_TAB_DRAFTS entries, always keeping `keep`. */
function trimmed(map: DraftMap, keep: string): DraftMap {
  const ids = Object.keys(map).sort((a, b) => stamp(map[b]) - stamp(map[a]));
  const out: DraftMap = {};
  if (map[keep]) out[keep] = map[keep];
  for (const id of ids) {
    if (Object.keys(out).length >= MAX_TAB_DRAFTS) break;
    out[id] = map[id];
  }
  return out;
}

function writeMap(map: DraftMap, keep: string): boolean {
  try {
    if (typeof localStorage === "undefined") return false;
    try {
      localStorage.setItem(BUILDER_DRAFTS_KEY, JSON.stringify(trimmed(map, keep)));
      return true;
    } catch {
      // Over quota: other tabs' drafts give way to this one.
      if (!map[keep]) return false;
      localStorage.setItem(BUILDER_DRAFTS_KEY, JSON.stringify({ [keep]: map[keep] }));
      return true;
    }
  } catch {
    return false;
  }
}

function readLegacy(): Draft {
  try {
    if (typeof localStorage === "undefined") return {};
    const raw = localStorage.getItem(BUILDER_DRAFT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!isObject(parsed) || !fresh(parsed, Date.now())) return {};
    return parsed;
  } catch {
    return {};
  }
}

function newTabId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  } catch {
    /* fall through */
  }
  return `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

/** `draft` with the posting and its work removed and the résumé kept. */
export function withoutPosting(draft: Draft): Draft {
  const out: Draft = { ...draft };
  for (const key of POSTING_KEYS) delete out[key];
  const session = out.builderSession;
  if (isObject(session)) {
    const kept: Draft = {};
    for (const key of RESUME_SESSION_KEYS) if (key in session) kept[key] = session[key];
    out.builderSession = kept;
  }
  return out;
}

/** The draft most recently saved by any tab (the legacy record counts as one). */
function newestDraft(map: DraftMap): Draft {
  let best: Draft = readLegacy();
  for (const d of Object.values(map)) if (stamp(d) > stamp(best)) best = d;
  return best;
}

/**
 * This tab's id, created on first use. A tab that has no id yet gets its first
 * draft here:
 *  - a brand-new tab starts from the newest résumé, without its posting;
 *  - a tab opened before tabs had ids (marker "1") was the one that wrote the
 *    shared record, so it keeps that record whole.
 */
export function builderTabId(): string {
  let marker: string | null = null;
  try {
    if (typeof sessionStorage === "undefined") return SHARED_ID;
    marker = sessionStorage.getItem(BUILDER_TAB_MARKER);
    if (marker && marker !== LEGACY_MARKER) return marker;
  } catch {
    return SHARED_ID;
  }
  const id = newTabId();
  try {
    sessionStorage.setItem(BUILDER_TAB_MARKER, id);
  } catch {
    return SHARED_ID;
  }
  const map = readMap();
  const seed = marker === LEGACY_MARKER ? readLegacy() : withoutPosting(newestDraft(map));
  if (Object.keys(seed).length) {
    map[id] = { ...seed, _ts: Date.now() };
    writeMap(map, id);
  }
  return id;
}

export function loadBuilderDraft(): Draft {
  const id = builderTabId();
  if (id === SHARED_ID) return readLegacy();
  return readMap()[id] ?? {};
}

export function patchBuilderDraft(patch: Draft): boolean {
  const id = builderTabId();
  if (id === SHARED_ID) {
    try {
      if (typeof localStorage === "undefined") return false;
      localStorage.setItem(BUILDER_DRAFT_KEY, JSON.stringify({ ...readLegacy(), ...patch, _ts: Date.now() }));
      return true;
    } catch {
      return false;
    }
  }
  const map = readMap();
  map[id] = { ...(map[id] ?? {}), ...patch, _ts: Date.now() };
  return writeMap(map, id);
}

export function clearBuilderDraft(): void {
  const id = builderTabId();
  try {
    if (typeof localStorage === "undefined") return;
    if (id === SHARED_ID) {
      localStorage.removeItem(BUILDER_DRAFT_KEY);
      return;
    }
    const map = readMap();
    delete map[id];
    localStorage.setItem(BUILDER_DRAFTS_KEY, JSON.stringify(map));
  } catch {
    /* private mode */
  }
}

/** Kept for callers written before drafts were per tab; the same as loadBuilderDraft. */
export function loadBuilderDraftForTab(): Draft {
  return loadBuilderDraft();
}
