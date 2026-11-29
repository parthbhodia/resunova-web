"use client";

/**
 * Release notes, for the admin dashboard: write the note for a website
 * upgrade, see it as users will, publish it (now or later), unpublish it.
 *
 * What it does to the app: a published note appears in every signed-in
 * person's What's new panel, with a blue dot on their account menu until they
 * read it. A note marked "Show upgrade prompt" also opens a one-time card on
 * their next visit. People who signed up after a note was published never see
 * it as unread. Nothing is emailed.
 *
 * Saving never publishes; publishing is its own button. The preview is the real
 * panel entry (components/WhatsNew.tsx ReleaseNoteCard).
 */

import { useCallback, useEffect, useState, type CSSProperties, type FormEvent } from "react";
import { AdminChartCard } from "@/components/admin/charts";
import { ReleaseNoteCard } from "@/components/WhatsNew";
import { Button } from "@/components/ui/button";
import { LINK_PRESETS } from "@/lib/adminAnnouncements";
import {
  RELEASE_NOTE_LIMITS as L,
  draftErrors,
  emptyDraft,
  listReleaseNotes,
  noteToDraft,
  publishReleaseNote,
  saveReleaseNote,
  unpublishReleaseNote,
  type AdminReleaseNote,
  type Draft,
  type FieldErrors,
  type FieldKey,
  type ReleaseNoteStatus,
} from "@/lib/adminReleaseNotes";
import { KIND_LABELS, RELEASE_NOTE_KINDS, type ReleaseNote, type ReleaseNoteKind } from "@/lib/releaseNotes";

// Survives the RouterView unmount, like the announcements list.
let _cache: AdminReleaseNote[] | null = null;

const inputStyle: CSSProperties = {
  width: "100%", border: "1px solid var(--border)", borderRadius: 8, padding: "8px 10px",
  fontSize: 14, fontFamily: "inherit", background: "var(--surface)", color: "var(--text)",
};
const labelStyle: CSSProperties = { display: "block", fontSize: 13, fontWeight: 600, marginBottom: 4 };
const hintStyle: CSSProperties = { fontSize: 12, color: "var(--muted)", margin: "4px 0 0" };
const errorStyle: CSSProperties = { fontSize: 12, color: "var(--red-ink)", margin: "4px 0 0" };
const chipStyle: CSSProperties = {
  fontSize: 12, padding: "3px 9px", borderRadius: 999, border: "1px solid var(--border)",
  background: "var(--surface2)", color: "var(--text)", cursor: "pointer", fontFamily: "inherit",
};

const BADGE: Record<ReleaseNoteStatus, { label: string; bg: string; fg: string }> = {
  published: { label: "Published", bg: "var(--green-bg)", fg: "var(--green-ink)" },
  scheduled: { label: "Scheduled", bg: "var(--amber-bg)", fg: "var(--amber-ink)" },
  draft: { label: "Draft", bg: "var(--surface2)", fg: "var(--muted)" },
};

function when(iso: string | null): string {
  const ms = iso ? Date.parse(iso) : NaN;
  if (Number.isNaN(ms)) return "";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(ms));
}

function statusText(item: AdminReleaseNote): string {
  if (item.status === "draft") return "Not published";
  if (item.status === "scheduled") return `Publishes ${when(item.publishedAt)}`;
  const reads = item.readCount === 1 ? "1 person has read it" : `${item.readCount} people have read it`;
  return `Published ${when(item.publishedAt)} · ${reads}`;
}

function Counter({ value, max }: { value: string; max: number }) {
  const length = value.replace(/\s+/g, " ").trim().length;
  return <span style={{ float: "right", fontWeight: 400, color: length > max ? "var(--red-ink)" : "var(--muted)" }}>{length}/{max}</span>;
}

/** The draft as the panel will render it. */
function previewNote(draft: Draft): ReleaseNote {
  const items = draft.items.filter((i) => i.text.trim()).map((i) => ({ kind: i.kind, text: i.text.trim() }));
  return {
    id: "preview",
    version: draft.version.trim() || "version",
    title: draft.title.trim() || "Your title",
    summary: draft.summary.trim() || "Your one-line summary appears here.",
    body: draft.body.trim() || null,
    items: items.length > 0 ? items : [{ kind: "new", text: "Your first item appears here." }],
    imageUrl: draft.imageUrl.trim() || null,
    imageAlt: draft.imageAlt.trim() || null,
    href: draft.href.trim() || null,
    cta: draft.href.trim() ? draft.cta.trim() || null : null,
    highlight: draft.highlight,
    publishedAt: new Date().toISOString(),
    read: false,
  };
}

export default function ReleaseNotesPanel() {
  const [draft, setDraft] = useState<Draft>(() => emptyDraft());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [attempted, setAttempted] = useState(false);
  const [serverFields, setServerFields] = useState<FieldErrors>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [items, setItems] = useState<AdminReleaseNote[] | null>(_cache);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [scheduleFor, setScheduleFor] = useState<Record<string, string>>({});

  const showList = useCallback((result: Awaited<ReturnType<typeof listReleaseNotes>>) => {
    if (result.ok) {
      _cache = result.items;
      setItems(result.items);
      setLoadError(null);
    } else {
      setLoadError(result.message);
    }
  }, []);

  const refresh = useCallback(async () => showList(await listReleaseNotes()), [showList]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const result = await listReleaseNotes();
      if (alive) showList(result);
    })();
    return () => {
      alive = false;
    };
  }, [showList]);

  const errors = draftErrors(draft);
  const shown = (field: FieldKey) => serverFields[field] ?? (attempted ? errors[field] : undefined);

  const edit = <K extends keyof Draft>(field: K, value: Draft[K]) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setServerFields((current) => ({ ...current, [field]: undefined }));
  };

  const editItem = (index: number, patch: Partial<{ kind: ReleaseNoteKind; text: string }>) => {
    edit("items", draft.items.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  };

  const reset = () => {
    setDraft(emptyDraft());
    setEditingId(null);
    setAttempted(false);
    setServerFields({});
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setAttempted(true);
    setMessage(null);
    if (Object.keys(errors).length > 0) return;
    setBusy("save");
    const result = await saveReleaseNote(draft, editingId ?? undefined);
    setBusy(null);
    if (!result.ok) {
      setServerFields(result.fields);
      setMessage({ kind: "err", text: result.message });
      return;
    }
    const wasEditing = editingId !== null;
    reset();
    setMessage({
      kind: "ok",
      text: wasEditing
        ? "Saved. If it was published, people see the new text the next time they open the app."
        : "Saved as a draft. Publish it from the list below when the upgrade is live.",
    });
    await refresh();
  };

  const startEdit = (item: AdminReleaseNote) => {
    setDraft(noteToDraft(item));
    setEditingId(item.id);
    setAttempted(false);
    setServerFields({});
    setMessage(null);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const act = async (item: AdminReleaseNote, action: "publish" | "unpublish") => {
    setBusy(`${action}:${item.id}`);
    setMessage(null);
    const at = scheduleFor[item.id];
    const result = action === "publish" ? await publishReleaseNote(item.id, at) : await unpublishReleaseNote(item.id);
    setBusy(null);
    if (!result.ok) {
      setMessage({ kind: "err", text: result.fields.publishedAt ?? result.message });
    } else if (action === "publish") {
      setMessage({
        kind: "ok",
        text: result.note.status === "scheduled"
          ? `Scheduled for ${when(result.note.publishedAt)}.`
          : "Published. Signed-in people see a dot on their account menu the next time they open the app.",
      });
      setScheduleFor((current) => ({ ...current, [item.id]: "" }));
    } else {
      setMessage({ kind: "ok", text: "Unpublished. It is a draft again; nobody sees it." });
    }
    await refresh();
  };

  return (
    <div>
      <p style={{ fontSize: 13, color: "var(--muted)", margin: "0 0 16px", maxWidth: "68ch" }}>
        Write one release note for each website upgrade. Published notes show in every signed-in
        person&apos;s What&apos;s new panel, with a dot on their account menu until they read it. Unlike
        announcements, notes do not expire: they are the history of what changed. Nothing is emailed.
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16, alignItems: "start" }}>
        <AdminChartCard title={editingId ? "Edit release note" : "New release note"}>
          <form onSubmit={submit} noValidate style={{ display: "grid", gap: 14 }}>
            <div>
              <label htmlFor="rn-version" style={labelStyle}>Version</label>
              <input id="rn-version" style={inputStyle} value={draft.version} onChange={(e) => edit("version", e.target.value)} />
              {shown("version") ? <p role="alert" style={errorStyle}>{shown("version")}</p> : <p style={hintStyle}>Usually the release date. Each version is used once.</p>}
            </div>
            <div>
              <label htmlFor="rn-title" style={labelStyle}>Title <Counter value={draft.title} max={L.title} /></label>
              <input id="rn-title" style={inputStyle} value={draft.title} onChange={(e) => edit("title", e.target.value)} />
              {shown("title") ? <p role="alert" style={errorStyle}>{shown("title")}</p> : null}
            </div>
            <div>
              <label htmlFor="rn-summary" style={labelStyle}>Summary <Counter value={draft.summary} max={L.summary} /></label>
              <textarea id="rn-summary" rows={2} style={{ ...inputStyle, resize: "vertical" }} value={draft.summary} onChange={(e) => edit("summary", e.target.value)} />
              {shown("summary") ? <p role="alert" style={errorStyle}>{shown("summary")}</p> : null}
            </div>

            <fieldset style={{ border: 0, margin: 0, padding: 0, display: "grid", gap: 8 }}>
              <legend style={{ ...labelStyle, padding: 0 }}>What changed</legend>
              {draft.items.map((item, index) => (
                <div key={index} style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <select
                    id={`rn-item-kind-${index}`}
                    aria-label={`Item ${index + 1} tag`}
                    value={item.kind}
                    onChange={(e) => editItem(index, { kind: e.target.value as ReleaseNoteKind })}
                    style={{ ...inputStyle, width: 112, flex: "none" }}
                  >
                    {RELEASE_NOTE_KINDS.map((kind) => (
                      <option key={kind} value={kind}>{KIND_LABELS[kind]}</option>
                    ))}
                  </select>
                  <input
                    id={`rn-item-text-${index}`}
                    aria-label={`Item ${index + 1} text`}
                    style={{ ...inputStyle, minWidth: 0 }}
                    value={item.text}
                    onChange={(e) => editItem(index, { text: e.target.value })}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`Remove item ${index + 1}`}
                    disabled={draft.items.length === 1}
                    onClick={() => edit("items", draft.items.filter((_, i) => i !== index))}
                  >
                    Remove
                  </Button>
                </div>
              ))}
              <div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={draft.items.length >= L.items}
                  onClick={() => edit("items", [...draft.items, { kind: "improved", text: "" }])}
                >
                  Add item
                </Button>
              </div>
              {shown("items") ? <p role="alert" style={errorStyle}>{shown("items")}</p> : null}
            </fieldset>

            <div>
              <label htmlFor="rn-body" style={labelStyle}>Details (optional) <Counter value={draft.body} max={L.body} /></label>
              <textarea id="rn-body" rows={3} style={{ ...inputStyle, resize: "vertical" }} value={draft.body} onChange={(e) => edit("body", e.target.value)} />
              {shown("body") ? <p role="alert" style={errorStyle}>{shown("body")}</p> : null}
            </div>
            <div>
              <label htmlFor="rn-href" style={labelStyle}>Link (optional)</label>
              <input id="rn-href" style={inputStyle} placeholder="/?view=jobs" value={draft.href} onChange={(e) => edit("href", e.target.value)} />
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
                {LINK_PRESETS.map((preset) => (
                  <button key={preset.href} type="button" onClick={() => edit("href", preset.href)} style={chipStyle}>
                    {preset.label}
                  </button>
                ))}
              </div>
              {shown("href") ? <p role="alert" style={errorStyle}>{shown("href")}</p> : <p style={hintStyle}>A page inside Resunova. Full web addresses are not allowed.</p>}
            </div>
            <div>
              <label htmlFor="rn-cta" style={labelStyle}>Button label (optional) <Counter value={draft.cta} max={L.cta} /></label>
              <input id="rn-cta" style={inputStyle} placeholder="Try it" value={draft.cta} onChange={(e) => edit("cta", e.target.value)} />
              {shown("cta") ? <p role="alert" style={errorStyle}>{shown("cta")}</p> : null}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12 }}>
              <div>
                <label htmlFor="rn-image" style={labelStyle}>Image address (optional)</label>
                <input id="rn-image" style={inputStyle} value={draft.imageUrl} onChange={(e) => edit("imageUrl", e.target.value)} />
                {shown("imageUrl") ? <p role="alert" style={errorStyle}>{shown("imageUrl")}</p> : <p style={hintStyle}>Uploaded to Resunova&apos;s storage, or a path on the site.</p>}
              </div>
              <div>
                <label htmlFor="rn-image-alt" style={labelStyle}>Image description</label>
                <input id="rn-image-alt" style={inputStyle} value={draft.imageAlt} onChange={(e) => edit("imageAlt", e.target.value)} />
                {shown("imageAlt") ? <p role="alert" style={errorStyle}>{shown("imageAlt")}</p> : null}
              </div>
            </div>
            <label htmlFor="rn-highlight" style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 13 }}>
              <input id="rn-highlight" type="checkbox" checked={draft.highlight} onChange={(e) => edit("highlight", e.target.checked)} style={{ marginTop: 3 }} />
              <span>
                <strong style={{ fontWeight: 600 }}>Show upgrade prompt</strong>
                <span style={{ display: "block", color: "var(--muted)", fontSize: 12 }}>
                  Opens a one-time card on each person&apos;s next visit. Keep this for upgrades people would notice.
                </span>
              </span>
            </label>
            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <Button type="submit" disabled={busy === "save"}>
                {busy === "save" ? "Saving…" : editingId ? "Save changes" : "Save draft"}
              </Button>
              {editingId ? <Button type="button" variant="ghost" onClick={reset}>Cancel</Button> : null}
              {message ? (
                <span role={message.kind === "err" ? "alert" : "status"} style={{ fontSize: 13, color: message.kind === "err" ? "var(--red-ink)" : "var(--green-ink)" }}>
                  {message.text}
                </span>
              ) : null}
            </div>
          </form>
        </AdminChartCard>

        <AdminChartCard title="What people will see" cap="The same entry people get in their What's new panel.">
          <div style={{ maxWidth: 420 }} data-release-note-preview>
            <ReleaseNoteCard note={previewNote(draft)} onLink={() => {}} />
          </div>
        </AdminChartCard>
      </div>

      <AdminChartCard title="Release notes" style={{ marginTop: 16 }}>
        {loadError ? <p role="alert" style={{ ...errorStyle, marginBottom: 10, fontSize: 13 }}>{loadError}</p> : null}
        {items === null && !loadError ? (
          <div style={{ height: 80, borderRadius: 10, background: "var(--surface2)", opacity: 0.6 }} />
        ) : items && items.length === 0 ? (
          <p style={{ fontSize: 13, color: "var(--muted)", margin: 0 }}>Nothing yet. Saved release notes are listed here.</p>
        ) : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 10 }}>
            {(items ?? []).map((item) => {
              const badge = BADGE[item.status];
              return (
                <li key={item.id} style={{ border: "1px solid var(--border)", borderRadius: 10, padding: "11px 13px", display: "flex", gap: 12, justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap" }}>
                  <div style={{ minWidth: 0, flex: "1 1 260px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 12, color: "var(--muted)", fontFamily: "var(--font-mono, monospace)" }}>{item.version}</span>
                      <span style={{ fontSize: 14, fontWeight: 600 }}>{item.title}</span>
                      <span style={{ fontSize: 12, fontWeight: 600, padding: "1px 8px", borderRadius: 999, background: badge.bg, color: badge.fg }}>{badge.label}</span>
                      {item.highlight ? <span style={{ fontSize: 12, color: "var(--accent-ink)" }}>Upgrade prompt</span> : null}
                    </div>
                    <p style={{ fontSize: 13, color: "var(--muted)", margin: "4px 0 0" }}>{item.summary}</p>
                    <p style={{ fontSize: 12, color: "var(--muted)", margin: "4px 0 0" }}>{statusText(item)}</p>
                  </div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                    <Button type="button" variant="ghost" size="sm" aria-label={`Edit ${item.title}`} onClick={() => startEdit(item)}>
                      Edit
                    </Button>
                    {item.status === "draft" ? (
                      <input
                        id={`rn-schedule-${item.id}`}
                        type="datetime-local"
                        aria-label={`Publish ${item.title} later (optional)`}
                        title="Blank publishes now"
                        style={{ ...inputStyle, width: 200, padding: "5px 8px", fontSize: 13 }}
                        value={scheduleFor[item.id] ?? ""}
                        onChange={(e) => setScheduleFor((current) => ({ ...current, [item.id]: e.target.value }))}
                      />
                    ) : null}
                    {item.status === "draft" ? (
                      <Button type="button" size="sm" aria-label={`Publish ${item.title}`} disabled={busy === `publish:${item.id}`} onClick={() => void act(item, "publish")}>
                        {busy === `publish:${item.id}` ? "Publishing…" : scheduleFor[item.id] ? "Schedule" : "Publish now"}
                      </Button>
                    ) : (
                      <Button type="button" variant="outline" size="sm" aria-label={`Unpublish ${item.title}`} disabled={busy === `unpublish:${item.id}`} onClick={() => void act(item, "unpublish")}>
                        {busy === `unpublish:${item.id}` ? "Unpublishing…" : "Unpublish"}
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </AdminChartCard>
    </div>
  );
}
