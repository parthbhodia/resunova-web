/**
 * What's new: the release notes a signed-in user sees, read through
 * resunova-api (/api/release-notes) and marked read there. Schema of record:
 * db/migrations/073_release_notes.sql. Rules: resunova-api
 * services/release_notes.py.
 *
 * Release notes are NOT announcements (lib/announcements.ts). An announcement
 * is a one-line nudge in the bell that ends; a release note is permanent
 * history, one per website upgrade, with read state the server keeps per user.
 *
 * ⚠️ TWO RULES THIS FILE EXISTS TO HOLD.
 *
 * 1. A FAILED READ MEANS "NOTHING NEW", NEVER AN ERROR. If the table is missing
 *    (migration not applied), the API is down or slow, or a row is malformed,
 *    the menu shows no dot and the shell behaves exactly as before. The read is
 *    time-boxed for that reason.
 *
 * 2. THE LINK IS AN IN-APP PATH OR IT IS DROPPED. `href` goes to router.push(),
 *    which will leave the site for an absolute URL. The database CHECK and the
 *    API reject it too; this is the same rule as lib/announcements.ts.
 */
import { apiFetch } from "@/lib/apiClient";
import { isInAppPath } from "@/lib/announcements";

export const RELEASE_NOTES_READ_TIMEOUT_MS = 4000;

export type ReleaseNoteKind = "new" | "improved" | "fixed";
export const RELEASE_NOTE_KINDS: readonly ReleaseNoteKind[] = ["new", "improved", "fixed"];
export const KIND_LABELS: Record<ReleaseNoteKind, string> = { new: "New", improved: "Improved", fixed: "Fixed" };

export type ReleaseNoteItem = { kind: ReleaseNoteKind; text: string };

export type ReleaseNote = {
  id: string;
  version: string;
  title: string;
  summary: string;
  body: string | null;
  items: ReleaseNoteItem[];
  imageUrl: string | null;
  imageAlt: string | null;
  href: string | null;
  cta: string | null;
  highlight: boolean;
  publishedAt: string | null;
  read: boolean;
};

export type ReleaseNotesState = {
  notes: ReleaseNote[];
  unreadCount: number;
  /** The note the upgrade prompt opens for, or null. */
  promptId: string | null;
};

export type ReadSource = "prompt" | "panel" | "mark_all";

export const EMPTY_STATE: ReleaseNotesState = { notes: [], unreadCount: 0, promptId: null };

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);

function toItem(raw: unknown): ReleaseNoteItem | null {
  if (!raw || typeof raw !== "object") return null;
  const { kind, text } = raw as { kind?: unknown; text?: unknown };
  if (!RELEASE_NOTE_KINDS.includes(kind as ReleaseNoteKind)) return null;
  const clean = str(text);
  return clean ? { kind: kind as ReleaseNoteKind, text: clean } : null;
}

/** One note off the wire, or null when it is not complete. An unsafe link is dropped, not the note. */
export function toReleaseNote(raw: unknown): ReleaseNote | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = str(r.id);
  const title = str(r.title);
  const summary = str(r.summary);
  if (!id || !title || !summary) return null;
  const items = Array.isArray(r.items) ? r.items.map(toItem).filter((i): i is ReleaseNoteItem => i !== null) : [];
  const href = isInAppPath(r.href) ? r.href : null;
  const image = str(r.imageUrl);
  return {
    id,
    version: str(r.version) ?? "",
    title,
    summary,
    body: str(r.body),
    items,
    imageUrl: image,
    imageAlt: image ? str(r.imageAlt) : null,
    href,
    cta: href ? str(r.cta) : null,
    highlight: r.highlight === true,
    publishedAt: str(r.publishedAt),
    read: r.read !== false,
  };
}

/** The GET body as state. Anything unexpected is the empty state. */
export function toState(body: unknown): ReleaseNotesState {
  if (!body || typeof body !== "object") return EMPTY_STATE;
  const b = body as Record<string, unknown>;
  if (!Array.isArray(b.notes)) return EMPTY_STATE;
  const notes = b.notes.map(toReleaseNote).filter((n): n is ReleaseNote => n !== null);
  const unreadCount = notes.filter((n) => !n.read).length;
  const promptId = typeof b.promptId === "string" && notes.some((n) => n.id === b.promptId && !n.read)
    ? b.promptId
    : null;
  return { notes, unreadCount, promptId };
}

/** The state after `ids` are read here, before the server answers. */
export function markReadLocally(state: ReleaseNotesState, ids: "all" | readonly string[]): ReleaseNotesState {
  const hit = (id: string) => ids === "all" || ids.includes(id);
  const notes = state.notes.map((n) => (hit(n.id) && !n.read ? { ...n, read: true } : n));
  return {
    notes,
    unreadCount: notes.filter((n) => !n.read).length,
    promptId: state.promptId && hit(state.promptId) ? null : state.promptId,
  };
}

/** Published notes for the signed-in user. Any failure or timeout is the empty state. */
export async function fetchReleaseNotes(): Promise<ReleaseNotesState> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const read = apiFetch("/api/release-notes").then(async (resp) => {
      if (!resp.ok) return EMPTY_STATE;
      try {
        return toState(await resp.json());
      } catch {
        return EMPTY_STATE;
      }
    });
    const timeout = new Promise<ReleaseNotesState>((resolve) => {
      timer = setTimeout(() => resolve(EMPTY_STATE), RELEASE_NOTES_READ_TIMEOUT_MS);
    });
    return await Promise.race([read, timeout]);
  } catch {
    return EMPTY_STATE;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Tell the server. Fire and forget: a failure only means the dot may come back next visit. */
export async function sendRead(ids: "all" | readonly string[], source: ReadSource): Promise<void> {
  if (ids !== "all" && ids.length === 0) return;
  try {
    await apiFetch("/api/release-notes/read", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: ids === "all" ? "all" : [...ids], source }),
    });
  } catch {
    /* next GET is the source of truth */
  }
}

/** "Nov 28, 2026" for an ISO instant, or "" when it cannot be read. */
export function publishedLabel(iso: string | null): string {
  const ms = iso ? Date.parse(iso) : NaN;
  if (Number.isNaN(ms)) return "";
  return new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// ── One shared store ─────────────────────────────────────────────────────────
// The rail menu, the phone's More tab, the panel and the prompt all read the
// same notes. One fetch per signed-in session feeds them all.

type Listener = (state: ReleaseNotesState) => void;
let current: ReleaseNotesState = EMPTY_STATE;
const listeners = new Set<Listener>();

export function getReleaseNotesState(): ReleaseNotesState {
  return current;
}

export function setReleaseNotesState(next: ReleaseNotesState): void {
  current = next;
  listeners.forEach((fn) => fn(next));
}

export function subscribeReleaseNotes(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Mark read here and on the server. */
export function markRead(ids: "all" | readonly string[], source: ReadSource): void {
  const before = current;
  const targets = ids === "all" ? "all" : ids.filter((id) => before.notes.some((n) => n.id === id && !n.read));
  if (targets !== "all" && targets.length === 0) return;
  if (targets === "all" && before.unreadCount === 0) return;
  setReleaseNotesState(markReadLocally(before, targets));
  void sendRead(targets, source);
}

// The panel is opened from more than one place (the rail menu, the phone's
// More sheet, the prompt), and rendered once, by WhatsNewHost.
export const OPEN_WHATS_NEW_EVENT = "rn:open-whats-new";

export function openWhatsNew(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(OPEN_WHATS_NEW_EVENT));
}

/** Set by ProductNoticesHost when it shows an announcement card this session. */
export const NOTICE_SHOWN_SESSION_KEY = "rn_notice_shown_session_v1";

/**
 * Whether the upgrade prompt may open now: one popup at a time. Not while any
 * dialog is open (the first-run wizard, a sheet), and not in a session that
 * already showed an announcement card.
 */
export function promptMayOpen(doc: Document = document): boolean {
  try {
    if (window.sessionStorage.getItem(NOTICE_SHOWN_SESSION_KEY)) return false;
  } catch {
    /* storage blocked: fall through to the dialog check */
  }
  return doc.querySelector('[role="dialog"], [role="alertdialog"]') === null;
}
