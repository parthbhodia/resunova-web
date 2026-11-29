/**
 * The admin dashboard's side of release notes: the draft, its checks, and the
 * calls to resunova-api (/api/admin/release-notes).
 *
 * The checks here only exist so a mistake shows before the request. The server
 * (services/release_notes.py) and the database (migration 073) decide again,
 * and a server refusal is shown field by field.
 */
import { apiFetch } from "@/lib/apiClient";
import { isInAppPath } from "@/lib/announcements";
import { RELEASE_NOTE_KINDS, type ReleaseNoteItem, type ReleaseNoteKind } from "@/lib/releaseNotes";

export const RELEASE_NOTE_LIMITS = {
  version: 40, title: 80, summary: 280, body: 4000, itemText: 200, items: 20, cta: 24, imageAlt: 160,
} as const;

const VERSION_RE = /^[a-z0-9][a-z0-9._-]{0,39}$/;
/** Same prefix as the database CHECK and the API: this project's public Storage bucket. */
export const IMAGE_URL_PREFIX = "https://eiumlptnsmowvkxucprl.supabase.co/storage/v1/object/public/";

export type ReleaseNoteStatus = "draft" | "scheduled" | "published";

export type AdminReleaseNote = {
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
  createdAt: string | null;
  updatedAt: string | null;
  status: ReleaseNoteStatus;
  readCount: number;
};

export type Draft = {
  version: string;
  title: string;
  summary: string;
  body: string;
  items: Array<{ kind: ReleaseNoteKind; text: string }>;
  imageUrl: string;
  imageAlt: string;
  href: string;
  cta: string;
  highlight: boolean;
};

export type FieldKey = "version" | "title" | "summary" | "body" | "items" | "imageUrl" | "imageAlt" | "href" | "cta" | "publishedAt";
export type FieldErrors = Partial<Record<FieldKey, string>>;

/** A version for today, like 2026.11.28, so nobody has to invent one. */
export function todayVersion(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}.${pad(now.getMonth() + 1)}.${pad(now.getDate())}`;
}

export function emptyDraft(now: Date = new Date()): Draft {
  return {
    version: todayVersion(now), title: "", summary: "", body: "",
    items: [{ kind: "new", text: "" }], imageUrl: "", imageAlt: "", href: "", cta: "", highlight: false,
  };
}

export function noteToDraft(note: AdminReleaseNote): Draft {
  return {
    version: note.version,
    title: note.title,
    summary: note.summary,
    body: note.body ?? "",
    items: note.items.length > 0 ? note.items.map((i) => ({ ...i })) : [{ kind: "new", text: "" }],
    imageUrl: note.imageUrl ?? "",
    imageAlt: note.imageAlt ?? "",
    href: note.href ?? "",
    cta: note.cta ?? "",
    highlight: note.highlight,
  };
}

const collapse = (value: string) => value.replace(/\s+/g, " ").trim();

function allowedImage(url: string): boolean {
  if (url.length > 300 || /[\s\\]/.test(url)) return false;
  if (url.startsWith("/") && !url.startsWith("//")) return true;
  return url.startsWith(IMAGE_URL_PREFIX) && url.length > IMAGE_URL_PREFIX.length;
}

/** Problems with a draft, by field. Empty means it can be sent. */
export function draftErrors(draft: Draft): FieldErrors {
  const errors: FieldErrors = {};
  const L = RELEASE_NOTE_LIMITS;
  const version = draft.version.trim().toLowerCase();
  if (!version) errors.version = "Add a version, like 2026.12.02.";
  else if (!VERSION_RE.test(version)) errors.version = "Use lowercase letters, digits, dots, dashes or underscores.";
  const title = collapse(draft.title);
  if (!title) errors.title = "Add a title.";
  else if (title.length > L.title) errors.title = `Keep the title to ${L.title} characters.`;
  const summary = collapse(draft.summary);
  if (!summary) errors.summary = "Add a one-line summary.";
  else if (summary.length > L.summary) errors.summary = `Keep the summary to ${L.summary} characters.`;
  if (draft.body.trim().length > L.body) errors.body = `Keep the details to ${L.body} characters.`;

  const items = draft.items.filter((i) => collapse(i.text));
  if (items.length === 0) errors.items = "Add at least one item.";
  else if (items.length > L.items) errors.items = `Keep it to ${L.items} items.`;
  else if (items.some((i) => collapse(i.text).length > L.itemText)) errors.items = `Keep each item to ${L.itemText} characters.`;
  else if (items.some((i) => !RELEASE_NOTE_KINDS.includes(i.kind))) errors.items = "Every item needs a tag.";

  const href = draft.href.trim();
  const cta = collapse(draft.cta);
  if (href && !isInAppPath(href)) errors.href = "Use a page inside Resunova, like /?view=jobs. Full web addresses are not allowed.";
  if (cta && !href) errors.cta = "A button needs a link.";
  else if (cta.length > L.cta) errors.cta = `Keep the button label to ${L.cta} characters.`;

  const image = draft.imageUrl.trim();
  if (image && !allowedImage(image)) errors.imageUrl = "Use an image uploaded to Resunova's storage, or a path on the site.";
  if (collapse(draft.imageAlt) && !image) errors.imageAlt = "An image description needs an image.";
  else if (collapse(draft.imageAlt).length > L.imageAlt) errors.imageAlt = `Keep the description to ${L.imageAlt} characters.`;
  return errors;
}

/** The request body. Empty optional fields are sent as null. Blank item rows are dropped. */
export function draftToPayload(draft: Draft) {
  const opt = (value: string) => collapse(value) || null;
  return {
    version: draft.version.trim().toLowerCase(),
    title: collapse(draft.title),
    summary: collapse(draft.summary),
    body: draft.body.trim() || null,
    items: draft.items.filter((i) => collapse(i.text)).map((i) => ({ kind: i.kind, text: collapse(i.text) })),
    image_url: draft.imageUrl.trim() || null,
    image_alt: draft.imageUrl.trim() ? opt(draft.imageAlt) : null,
    href: draft.href.trim() || null,
    cta: draft.href.trim() ? opt(draft.cta) : null,
    highlight: draft.highlight,
  };
}

type ServerBody = {
  error?: string;
  fields?: Record<string, string>;
  releaseNotes?: AdminReleaseNote[];
  releaseNote?: AdminReleaseNote;
};

async function readBody(resp: Response): Promise<ServerBody> {
  try {
    return (await resp.json()) as ServerBody;
  } catch {
    return {};
  }
}

const OFFLINE = "Could not reach the server. Check your connection and try again.";

function describeFailure(status: number, body: ServerBody): string {
  if (body.error === "not_set_up") {
    return "The release notes tables are not set up yet. Apply migration 073 in Supabase, then try again.";
  }
  if (status === 401 || status === 403) return "Only admins can manage release notes. Sign in with an admin account.";
  if (status === 404) return "That release note no longer exists. Refresh the list.";
  return `Something went wrong (${status}). Try again.`;
}

const SERVER_FIELD: Record<string, FieldKey> = {
  version: "version", title: "title", summary: "summary", body: "body", items: "items",
  image_url: "imageUrl", image_alt: "imageAlt", href: "href", cta: "cta", published_at: "publishedAt",
};

export function fieldsFromServer(fields: Record<string, string> | undefined): FieldErrors {
  const out: FieldErrors = {};
  for (const [key, message] of Object.entries(fields ?? {})) {
    const mapped = SERVER_FIELD[key];
    if (mapped) out[mapped] = message;
  }
  return out;
}

export type ListResult = { ok: true; items: AdminReleaseNote[] } | { ok: false; message: string };
export type SaveResult =
  | { ok: true; note: AdminReleaseNote }
  | { ok: false; message: string; fields: FieldErrors };

export async function listReleaseNotes(): Promise<ListResult> {
  try {
    const resp = await apiFetch("/api/admin/release-notes");
    const body = await readBody(resp);
    if (!resp.ok || !Array.isArray(body.releaseNotes)) return { ok: false, message: describeFailure(resp.status, body) };
    return { ok: true, items: body.releaseNotes };
  } catch {
    return { ok: false, message: OFFLINE };
  }
}

async function send(path: string, method: string, payload?: unknown): Promise<SaveResult> {
  try {
    const resp = await apiFetch(path, {
      method,
      headers: payload === undefined ? undefined : { "Content-Type": "application/json" },
      body: payload === undefined ? undefined : JSON.stringify(payload),
    });
    const body = await readBody(resp);
    if (resp.ok && body.releaseNote) return { ok: true, note: body.releaseNote };
    const fields = fieldsFromServer(body.fields);
    return {
      ok: false,
      fields,
      message: Object.keys(fields).length > 0 ? "Fix the highlighted fields and try again." : describeFailure(resp.status, body),
    };
  } catch {
    return { ok: false, fields: {}, message: OFFLINE };
  }
}

/** Create a draft, or save edits to an existing note (its published state is kept). */
export function saveReleaseNote(draft: Draft, id?: string): Promise<SaveResult> {
  return id
    ? send(`/api/admin/release-notes/${encodeURIComponent(id)}`, "PATCH", draftToPayload(draft))
    : send("/api/admin/release-notes", "POST", draftToPayload(draft));
}

/** Publish now, or at `at` (a datetime-local value in the admin's own clock). */
export function publishReleaseNote(id: string, at?: string): Promise<SaveResult> {
  const ms = at ? Date.parse(at) : NaN;
  const published_at = Number.isNaN(ms) ? undefined : new Date(ms).toISOString();
  return send(`/api/admin/release-notes/${encodeURIComponent(id)}/publish`, "POST", { published_at });
}

export function unpublishReleaseNote(id: string): Promise<SaveResult> {
  return send(`/api/admin/release-notes/${encodeURIComponent(id)}/unpublish`, "POST");
}
