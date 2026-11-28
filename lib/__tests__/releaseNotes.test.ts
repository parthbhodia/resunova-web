import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockFetch } = vi.hoisted(() => ({ mockFetch: vi.fn() }));
vi.mock("@/lib/apiClient", () => ({ apiFetch: mockFetch }));

import {
  EMPTY_STATE,
  NOTICE_SHOWN_SESSION_KEY,
  RELEASE_NOTES_READ_TIMEOUT_MS,
  fetchReleaseNotes,
  getReleaseNotesState,
  markRead,
  markReadLocally,
  promptMayOpen,
  setReleaseNotesState,
  toReleaseNote,
  toState,
} from "@/lib/releaseNotes";

const reply = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body }) as unknown as Response;

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const note = (id: string, over: Record<string, unknown> = {}) => ({
  id, version: "2026.11.28", title: "Daily job alerts", summary: "Matches by email.",
  items: [{ kind: "new", text: "A morning email." }], highlight: false,
  publishedAt: "2026-11-28T12:00:00+00:00", read: false, ...over,
});

beforeEach(() => {
  mockFetch.mockReset();
  setReleaseNotesState(EMPTY_STATE);
  window.sessionStorage.clear();
});
afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
});

describe("reading notes off the wire", () => {
  it("drops an unsafe link but keeps the note, and drops malformed items", () => {
    const n = toReleaseNote(note(A, {
      href: "https://evil.com", cta: "Go",
      items: [{ kind: "new", text: "ok" }, { kind: "zzz", text: "no" }, { kind: "fixed" }, "junk"],
    }));
    expect(n).not.toBeNull();
    expect(n?.href).toBeNull();
    expect(n?.cta).toBeNull();
    expect(n?.items).toEqual([{ kind: "new", text: "ok" }]);
  });

  it("refuses a note without an id, title or summary", () => {
    expect(toReleaseNote(note(A, { title: "" }))).toBeNull();
    expect(toReleaseNote(note("", {}))).toBeNull();
    expect(toReleaseNote(null)).toBeNull();
  });

  it("counts unread itself and ignores a prompt id for a note that is read or missing", () => {
    expect(toState({ notes: [note(A), note(B, { read: true })], promptId: A })).toMatchObject({ unreadCount: 1, promptId: A });
    expect(toState({ notes: [note(A, { read: true })], promptId: A }).promptId).toBeNull();
    expect(toState({ notes: [note(A)], promptId: "missing" }).promptId).toBeNull();
    expect(toState({ nope: true })).toEqual(EMPTY_STATE);
  });
});

describe("fetchReleaseNotes never fails loudly", () => {
  it("is the empty state on a server error, a thrown fetch, or bad JSON", async () => {
    mockFetch.mockResolvedValueOnce(reply(503, { error: "not_set_up" }));
    expect(await fetchReleaseNotes()).toEqual(EMPTY_STATE);
    mockFetch.mockRejectedValueOnce(new Error("offline"));
    expect(await fetchReleaseNotes()).toEqual(EMPTY_STATE);
    mockFetch.mockResolvedValueOnce({ ok: true, status: 200, json: async () => { throw new Error("bad"); } });
    expect(await fetchReleaseNotes()).toEqual(EMPTY_STATE);
  });

  it("gives up after the timeout", async () => {
    vi.useFakeTimers();
    mockFetch.mockReturnValueOnce(new Promise(() => {}));
    const pending = fetchReleaseNotes();
    await vi.advanceTimersByTimeAsync(RELEASE_NOTES_READ_TIMEOUT_MS + 1);
    expect(await pending).toEqual(EMPTY_STATE);
  });

  it("returns the notes when the server answers", async () => {
    mockFetch.mockResolvedValueOnce(reply(200, { notes: [note(A)], unreadCount: 1, promptId: null }));
    expect((await fetchReleaseNotes()).unreadCount).toBe(1);
    expect(mockFetch).toHaveBeenCalledWith("/api/release-notes");
  });
});

describe("marking read", () => {
  it("updates locally at once and tells the server only about notes that were unread", () => {
    mockFetch.mockResolvedValue(reply(200, { unreadCount: 0 }));
    setReleaseNotesState(toState({ notes: [note(A), note(B, { read: true })], promptId: A }));
    markRead([A, B], "panel");
    expect(getReleaseNotesState()).toMatchObject({ unreadCount: 0, promptId: null });
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [path, init] = mockFetch.mock.calls[0];
    expect(path).toBe("/api/release-notes/read");
    expect(JSON.parse(String(init.body))).toEqual({ ids: [A], source: "panel" });
  });

  it("sends nothing when there is nothing unread", () => {
    setReleaseNotesState(toState({ notes: [note(A, { read: true })] }));
    markRead("all", "mark_all");
    markRead([A], "panel");
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("mark all clears every note and the prompt", () => {
    const s = markReadLocally(toState({ notes: [note(A), note(B)], promptId: B }), "all");
    expect(s.notes.every((n) => n.read)).toBe(true);
    expect(s.promptId).toBeNull();
  });
});

describe("one popup at a time", () => {
  it("waits while a dialog is open or after an announcement card this session", () => {
    expect(promptMayOpen()).toBe(true);
    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    document.body.appendChild(dialog);
    expect(promptMayOpen()).toBe(false);
    dialog.remove();
    window.sessionStorage.setItem(NOTICE_SHOWN_SESSION_KEY, "1");
    expect(promptMayOpen()).toBe(false);
  });
});
