"use client";

/**
 * What's new: the release-notes panel, the one-time upgrade prompt, and the
 * hook the account menus use for the unread dot. Data and rules:
 * lib/releaseNotes.ts.
 *
 * WhatsNewHost is mounted once by AppShell for a signed-in user. It fetches,
 * and renders the panel and the prompt. The rail menu and the phone's More
 * sheet only read the shared store and call openWhatsNew().
 *
 * READ STATE IS ONE THING. Closing the panel marks what it showed as read;
 * either button on the prompt marks that note read. There is no separate
 * "dismissed" flag, so the prompt never comes back, on any device.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  KIND_LABELS,
  OPEN_WHATS_NEW_EVENT,
  fetchReleaseNotes,
  getReleaseNotesState,
  markRead,
  openWhatsNew,
  promptMayOpen,
  publishedLabel,
  setReleaseNotesState,
  subscribeReleaseNotes,
  EMPTY_STATE,
  type ReleaseNote,
  type ReleaseNoteKind,
  type ReleaseNotesState,
} from "@/lib/releaseNotes";
import { FS, FW } from "@/lib/typography";

/** How long the prompt waits after load, and how often it re-checks for a free moment. */
export const PROMPT_FIRST_DELAY_MS = 1500;
export const PROMPT_RETRY_MS = 4000;
export const PROMPT_MAX_TRIES = 8;

const serverSnapshot = () => EMPTY_STATE;

export function useReleaseNotes(): ReleaseNotesState {
  return useSyncExternalStore(subscribeReleaseNotes, getReleaseNotesState, serverSnapshot);
}

/** The blue unread dot. Renders nothing when everything is read. */
export function UnreadDot({ className = "" }: { className?: string }) {
  const { unreadCount } = useReleaseNotes();
  if (unreadCount === 0) return null;
  return (
    <span
      data-testid="whats-new-dot"
      aria-hidden
      className={`pointer-events-none absolute size-2.5 rounded-full bg-[var(--accent)] ring-2 ring-[var(--surface)] ${className}`}
    />
  );
}

const TAG_CLASS: Record<ReleaseNoteKind, string> = {
  new: "bg-[var(--accent-bg)] text-[var(--accent-ink)]",
  improved: "bg-[var(--green-bg)] text-[var(--green-ink)]",
  fixed: "bg-[var(--amber-bg)] text-[var(--amber-ink)]",
};

function Tag({ kind }: { kind: ReleaseNoteKind }) {
  return (
    <span
      className={`inline-flex justify-self-start rounded-full px-2 py-0.5 uppercase tracking-wide ${TAG_CLASS[kind]}`}
      style={{ fontSize: FS.micro, fontWeight: FW.semibold }}
    >
      {KIND_LABELS[kind]}
    </span>
  );
}

function NoteImage({ note }: { note: ReleaseNote }) {
  if (!note.imageUrl) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={note.imageUrl}
      alt={note.imageAlt ?? ""}
      loading="lazy"
      className="w-full rounded-lg border border-[var(--border)] object-cover"
    />
  );
}

export function ReleaseNoteCard({ note, onLink }: { note: ReleaseNote; onLink: (href: string) => void }) {
  const date = publishedLabel(note.publishedAt);
  return (
    <article className="grid gap-2 border-b border-[var(--border)] py-4 last:border-b-0" data-testid="whats-new-note">
      <div className="flex flex-wrap items-baseline gap-2">
        <span className="font-mono text-[var(--dim)]" style={{ fontSize: FS.caption }}>
          {[note.version, date].filter(Boolean).join(" · ")}
        </span>
        {!note.read ? (
          <span
            className="inline-flex items-center gap-1.5 uppercase tracking-wide text-[var(--accent-ink)]"
            style={{ fontSize: FS.micro, fontWeight: FW.semibold }}
          >
            <span aria-hidden className="size-1.5 rounded-full bg-[var(--accent)]" />
            Unread
          </span>
        ) : null}
      </div>
      <h3 className="m-0 text-[var(--text)]" style={{ fontSize: FS.subhead, fontWeight: FW.semibold }}>
        {note.title}
      </h3>
      <p className="m-0 text-[var(--muted)]" style={{ fontSize: FS.body }}>
        {note.summary}
      </p>
      <NoteImage note={note} />
      {note.items.length > 0 ? (
        <ul className="m-0 grid list-none gap-1.5 p-0">
          {note.items.map((item, i) => (
            <li
              key={i}
              className="grid grid-cols-1 items-baseline gap-1 text-[var(--text)] sm:grid-cols-[76px_1fr] sm:gap-2"
              style={{ fontSize: FS.body }}
            >
              <Tag kind={item.kind} />
              <span>{item.text}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {note.body ? (
        <p className="m-0 whitespace-pre-line text-[var(--muted)]" style={{ fontSize: FS.body }}>
          {note.body}
        </p>
      ) : null}
      {note.href && note.cta ? (
        <Button variant="outline" size="sm" className="justify-self-start" onClick={() => onLink(note.href as string)}>
          {note.cta}
        </Button>
      ) : null}
    </article>
  );
}

function ItemsSummary({ note }: { note: ReleaseNote }) {
  const counts = { new: 0, improved: 0, fixed: 0 };
  note.items.forEach((i) => {
    counts[i.kind] += 1;
  });
  const parts = [
    counts.new ? `${counts.new} new` : "",
    counts.improved ? `${counts.improved} improved` : "",
    counts.fixed ? `${counts.fixed} fixed` : "",
  ].filter(Boolean);
  if (parts.length === 0) return null;
  return (
    <p className="m-0 text-[var(--dim)]" style={{ fontSize: FS.small }}>
      In this release: {parts.join(", ")}.
    </p>
  );
}

export function WhatsNewHost({ userId }: { userId: string }) {
  const router = useRouter();
  const state = useReleaseNotes();
  const [panelOpen, setPanelOpen] = useState(false);
  const [promptNote, setPromptNote] = useState<ReleaseNote | null>(null);
  const shownRef = useRef<string[]>([]);
  const promptTried = useRef(false);

  useEffect(() => {
    let cancelled = false;
    promptTried.current = false;
    void fetchReleaseNotes().then((next) => {
      if (!cancelled) setReleaseNotesState(next);
    });
    return () => {
      cancelled = true;
      setReleaseNotesState(EMPTY_STATE);
    };
  }, [userId]);

  useEffect(() => {
    const onOpen = () => {
      shownRef.current = getReleaseNotesState().notes.filter((n) => !n.read).map((n) => n.id);
      setPanelOpen(true);
    };
    window.addEventListener(OPEN_WHATS_NEW_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_WHATS_NEW_EVENT, onOpen);
  }, []);

  // The upgrade prompt: once per load, only when nothing else is on screen.
  useEffect(() => {
    if (!state.promptId || promptTried.current) return;
    promptTried.current = true;
    const id = state.promptId;
    let tries = 0;
    let timer: number | undefined;
    const attempt = () => {
      tries += 1;
      const note = getReleaseNotesState().notes.find((n) => n.id === id && !n.read);
      if (!note) return;
      if (promptMayOpen()) {
        setPromptNote(note);
        return;
      }
      if (tries < PROMPT_MAX_TRIES) timer = window.setTimeout(attempt, PROMPT_RETRY_MS);
    };
    timer = window.setTimeout(attempt, PROMPT_FIRST_DELAY_MS);
    return () => {
      if (timer) window.clearTimeout(timer);
    };
  }, [state.promptId]);

  const closePanel = () => {
    setPanelOpen(false);
    markRead(shownRef.current, "panel");
    shownRef.current = [];
  };

  const closePrompt = (thenOpenPanel: boolean) => {
    const note = promptNote;
    setPromptNote(null);
    if (note) markRead([note.id], "prompt");
    if (thenOpenPanel) openWhatsNew();
  };

  const goTo = (href: string) => {
    closePanel();
    router.push(href);
  };

  return (
    <>
      <Sheet open={panelOpen} onOpenChange={(open) => (open ? setPanelOpen(true) : closePanel())}>
        <SheetContent
          side="right"
          showCloseButton={false}
          className="w-[min(420px,100vw)] gap-0 p-0 sm:max-w-[420px]"
        >
          <div className="flex items-center gap-2 border-b border-[var(--border)] py-3 pr-3 pl-5">
            <SheetTitle className="flex-1" style={{ fontSize: FS.subhead, fontWeight: FW.semibold }}>
              What&apos;s new
            </SheetTitle>
            <Button
              variant="ghost"
              size="sm"
              disabled={state.unreadCount === 0}
              onClick={() => {
                markRead("all", "mark_all");
                shownRef.current = [];
              }}
            >
              Mark all read
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={closePanel}>
              <XIcon aria-hidden />
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
            {state.notes.length === 0 ? (
              <p className="py-10 text-center text-[var(--muted)]" style={{ fontSize: FS.body }}>
                Nothing here yet. When Resunova gets an upgrade, you&apos;ll find the details here.
              </p>
            ) : (
              state.notes.map((note) => <ReleaseNoteCard key={note.id} note={note} onLink={goTo} />)
            )}
          </div>
        </SheetContent>
      </Sheet>

      <Dialog open={promptNote !== null} onOpenChange={(open) => (open ? null : closePrompt(false))}>
        {promptNote ? (
          <DialogContent className="max-w-md gap-3" data-testid="whats-new-prompt">
            <span
              className="uppercase tracking-wide text-[var(--accent-ink)]"
              style={{ fontSize: FS.caption, fontWeight: FW.semibold }}
            >
              New in Resunova{promptNote.publishedAt ? ` · ${publishedLabel(promptNote.publishedAt)}` : ""}
            </span>
            <DialogTitle style={{ fontSize: FS.title, fontWeight: FW.semibold }}>{promptNote.title}</DialogTitle>
            <NoteImage note={promptNote} />
            <DialogDescription style={{ fontSize: FS.body }}>{promptNote.summary}</DialogDescription>
            <ItemsSummary note={promptNote} />
            <div className="mt-1 flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={() => closePrompt(false)}>
                Not now
              </Button>
              <Button onClick={() => closePrompt(true)}>See what&apos;s new</Button>
            </div>
          </DialogContent>
        ) : null}
      </Dialog>
    </>
  );
}
