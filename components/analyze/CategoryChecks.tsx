"use client";

import React from "react";
import type { ScoreCheck } from "@/lib/countedScore";
import { FS, FW } from "@/lib/typography";

/**
 * What was counted to reach one category's score.
 *
 * Each row is one check from the API: what it looked for, what it found, and,
 * where it failed, the lines that failed it. This is the whole reason the
 * score can be trusted to move: a person can see which check a fix will flip
 * before they make it.
 *
 * A passing check is a tick and its name. A failing one carries its sentence
 * and up to three of the résumé's own lines. No colour is used alone to say
 * which is which: the mark and the words "Passed" / "To fix" carry it.
 */
export default function CategoryChecks({ checks }: { checks: readonly ScoreCheck[] }) {
  if (checks.length === 0) return null;
  // What needs doing comes first; what is already fine follows.
  const ordered = [...checks].sort((a, b) => Number(a.passed) - Number(b.passed));
  return (
    <ul
      aria-label="What was counted"
      style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 14 }}
    >
      {ordered.map((check) => (
        <li key={check.id} data-check={check.id} data-passed={check.passed ? "true" : "false"}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
            <span
              aria-hidden="true"
              style={{
                flexShrink: 0,
                width: 16,
                fontSize: FS.body,
                fontWeight: FW.bold,
                color: check.passed ? "var(--green-ink, #047857)" : "var(--amber-ink, #b45309)",
              }}
            >
              {check.passed ? "✓" : "○"}
            </span>
            <span style={{ fontSize: FS.body, fontWeight: FW.semibold, color: "var(--text)" }}>
              {check.label}
            </span>
            <span style={{ fontSize: FS.caption, fontWeight: FW.semibold, color: "var(--muted)", marginLeft: "auto", whiteSpace: "nowrap" }}>
              {check.passed ? "Passed" : "To fix"}
            </span>
          </div>
          {check.detail ? (
            <p style={{ margin: "2px 0 0 24px", fontSize: FS.body, color: "var(--muted)", lineHeight: 1.55, textWrap: "pretty" }}>
              {check.detail}
            </p>
          ) : null}
          {!check.passed && check.examples.length > 0 ? (
            <ul style={{ margin: "8px 0 0 24px", padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 6 }}>
              {check.examples.map((line, i) => (
                <li
                  key={`${check.id}-${i}`}
                  style={{
                    fontSize: FS.caption,
                    color: "var(--text)",
                    lineHeight: 1.5,
                    padding: "6px 10px",
                    borderRadius: 6,
                    background: "var(--surface2)",
                    overflowWrap: "anywhere",
                  }}
                >
                  {line}
                </li>
              ))}
            </ul>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
