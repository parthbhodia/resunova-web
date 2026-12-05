"use client";

/**
 * Title comparison, plus a way to change an Experience role's title.
 *
 * Title is not a queue row (rewriting a bullet to "be" the posting title is
 * the wrong fix). The comparison still lives here. The user can retitle a
 * real role themselves; aggressive mode can offer the posting's job (never its
 * level or team) on the closest existing role, and says why when it will not.
 */

import React, { useMemo, useState } from "react";
import type { RatingsData } from "@/lib/types";
import { isDetailedRatings } from "@/lib/types";
import {
  pickExperienceIndex,
  postingCoreTitle,
  renameableRoleIndex,
  titleChangeVerdict,
  titleKeptReason,
  titlesEqual,
} from "@/lib/experienceTitle";
import { FS, FW } from "@/lib/typography";

export type ExperienceRoleOption = {
  index: number;
  role: string;
  company: string;
};

export function TailorTitleNote({
  ratings,
  roles,
  aggressive = false,
  onApplyRoleTitle,
}: {
  ratings: RatingsData;
  roles?: readonly ExperienceRoleOption[];
  aggressive?: boolean;
  onApplyRoleTitle?: (index: number, title: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [draft, setDraft] = useState("");

  const jt = isDetailedRatings(ratings) ? ratings.job_title : undefined;
  const jd = (jt?.jd_title ?? "").trim();
  const mine = (jt?.resume_title ?? "").trim();
  const list = roles ?? [];
  const canEdit = typeof onApplyRoleTitle === "function" && list.length > 0;

  const suggestedIndex = useMemo(() => {
    if (!list.length || !jd) return -1;
    const rows = list.map((r) => ({ role: r.role, company: r.company }));
    // The most recent role that may change; with none, the closest by words,
    // so the note can say why that one is kept.
    const renameable = renameableRoleIndex(rows, jd);
    return renameable >= 0 ? renameable : pickExperienceIndex(rows, { jdTitle: jd });
  }, [jd, list]);

  if (!jt) return null;
  if (!jd && !mine) return null;

  const suggestedRole = suggestedIndex >= 0 ? list[suggestedIndex] : null;
  const verdict = suggestedRole && jd ? titleChangeVerdict(suggestedRole.role, jd) : null;
  /** The posting's job in the form the title rules allow, or "" when they refuse. */
  const allowedTitle = verdict?.ok ? verdict.title : "";
  const oneClick = aggressive && suggestedRole && allowedTitle;
  const keptReason = aggressive && suggestedRole && jd ? titleKeptReason(suggestedRole.role, jd) : "";
  /** What "match the posting" may put in the box: its job, never its level or team. */
  const postingJob = allowedTitle || postingCoreTitle(jd);

  const startEdit = (index: number, initial: string) => {
    setPicked(index);
    setDraft(initial);
    setEditing(true);
  };

  const applyDraft = () => {
    if (picked === null || !draft.trim() || !onApplyRoleTitle) return;
    onApplyRoleTitle(picked, draft.trim());
    setEditing(false);
  };

  return (
    <div
      data-testid="title-note"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 8,
        padding: "2px 2px 0",
        fontSize: FS.small,
        color: "var(--muted)",
      }}
    >
      <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
        {/* Not "Your title matches": that verb beside a low percentage read as
            a contradiction ("it does say Senior fullstack developer?"). The
            line states what is being compared, and the number names its unit so
            it can be checked against the two titles printed beside it. */}
        <span style={{ fontWeight: FW.semibold, color: "var(--text)" }}>
          Your title vs the posting&rsquo;s
        </span>
        {mine && jd ? (
          <span>
            {mine} vs {jd}
          </span>
        ) : null}
        <span style={{ fontWeight: FW.semibold, color: "var(--text)" }}>
          {Math.round(jt.score)}% overlap
        </span>
        {canEdit && !editing ? (
          <button
            type="button"
            data-testid="title-note-edit"
            onClick={() => startEdit(
              suggestedIndex >= 0 ? suggestedIndex : 0,
              allowedTitle || suggestedRole?.role || list[0]?.role || "",
            )}
            style={{
              background: "none",
              border: "none",
              padding: 0,
              cursor: "pointer",
              font: "inherit",
              fontWeight: FW.semibold,
              color: "var(--accent)",
            }}
          >
            Change a role title
          </button>
        ) : null}
      </div>

      {oneClick && suggestedRole && !editing ? (
        <div
          data-testid="title-note-aggressive"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            flexWrap: "wrap",
          }}
        >
          <span style={{ color: "var(--text)" }}>
            Aggressive: retitle {suggestedRole.role}
            {suggestedRole.company ? ` at ${suggestedRole.company}` : ""} to {allowedTitle}
          </span>
          <button
            type="button"
            data-testid="title-note-apply"
            onClick={() => onApplyRoleTitle?.(suggestedRole.index, allowedTitle)}
            style={{
              background: "var(--accent)",
              color: "var(--on-fill, #fff)",
              border: "none",
              borderRadius: 8,
              padding: "5px 12px",
              cursor: "pointer",
              font: "inherit",
              fontSize: FS.caption,
              fontWeight: FW.bold,
            }}
          >
            Use this title
          </button>
        </div>
      ) : null}

      {keptReason && !editing ? (
        <div data-testid="title-note-kept" style={{ color: "var(--muted)" }}>
          {keptReason}
        </div>
      ) : null}

      {editing && canEdit ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <label style={{ display: "flex", flexDirection: "column", gap: 3 }}>
            <span style={{ fontSize: FS.micro, fontWeight: FW.bold, letterSpacing: "0.07em", textTransform: "uppercase" }}>
              Role
            </span>
            <select
              value={picked ?? 0}
              onChange={(e) => {
                const i = Number(e.target.value);
                setPicked(i);
                const row = list.find((r) => r.index === i);
                if (row && (!draft.trim() || titlesEqual(draft, postingJob) || list.some((r) => titlesEqual(r.role, draft)))) {
                  const v = jd ? titleChangeVerdict(row.role, jd) : null;
                  setDraft(v?.ok ? v.title : row.role);
                }
              }}
              style={{
                font: "inherit",
                fontSize: FS.body,
                padding: "7px 10px",
                borderRadius: 8,
                border: "1px solid var(--border)",
                background: "var(--surface, var(--bg))",
                color: "var(--text)",
              }}
            >
              {list.map((r) => (
                <option key={r.index} value={r.index}>
                  {[r.role, r.company].filter(Boolean).join(" · ") || `Role ${r.index + 1}`}
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 3 }}>
            <span style={{ fontSize: FS.micro, fontWeight: FW.bold, letterSpacing: "0.07em", textTransform: "uppercase" }}>
              New title
            </span>
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={postingJob || "e.g. Software Engineer"}
              style={{
                font: "inherit",
                fontSize: FS.body,
                padding: "7px 10px",
                borderRadius: 8,
                border: "1px solid var(--accent)",
                background: "var(--surface, var(--bg))",
                color: "var(--text)",
              }}
            />
          </label>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            {jd ? (
              <button
                type="button"
                onClick={() => setDraft(postingJob)}
                style={{
                  background: "none",
                  border: "1px solid var(--accent)",
                  color: "var(--accent)",
                  borderRadius: 999,
                  padding: "5px 12px",
                  cursor: "pointer",
                  font: "inherit",
                  fontSize: FS.caption,
                  fontWeight: FW.semibold,
                }}
              >
                Match posting title
              </button>
            ) : null}
            <button
              type="button"
              disabled={!draft.trim()}
              onClick={applyDraft}
              style={{
                background: "var(--accent)",
                color: "var(--on-fill, #fff)",
                border: "none",
                borderRadius: 999,
                padding: "5px 14px",
                cursor: draft.trim() ? "pointer" : "not-allowed",
                font: "inherit",
                fontSize: FS.caption,
                fontWeight: FW.bold,
                opacity: draft.trim() ? 1 : 0.6,
              }}
            >
              Apply title
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              style={{
                background: "none",
                border: "none",
                color: "var(--muted)",
                cursor: "pointer",
                font: "inherit",
                fontSize: FS.caption,
                fontWeight: FW.semibold,
                padding: "5px 4px",
              }}
            >
              Cancel
            </button>
          </div>
          <p style={{ margin: 0, fontSize: FS.caption, color: "var(--dim, var(--muted))", lineHeight: 1.5 }}>
            This changes the job title under Experience, not the headline at the
            top. Not every title can change: use one only if it is the same job
            you did, and never the posting&rsquo;s level or team name.
          </p>
        </div>
      ) : null}
    </div>
  );
}
