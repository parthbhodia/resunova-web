/**
 * The presentational pieces of a job posting: its chrome (card padding, heading,
 * action buttons, icons) and its content (a fact row, its chip, the parsed
 * description).
 *
 * Shared by the in-app job pane (a client component) and the public job page
 * (a server component), so both render a posting the same way. That is why
 * there are no hooks and no "use client" here: either side can render them.
 *
 * ⚠️ WHY THE CHROME MOVED HERE, AND IT IS THE DURABLE PART: the public page
 * hand-copied it, with a comment claiming "same shapes as the in-app job pane".
 * The copies had already drifted, and nobody decided any of it — the heading
 * style was written out three times byte-identically, the padding of the same
 * three cards had become 24px, 26px and 22px, and the in-app apply buttons sat
 * at about 39px against the public page's 44px floor. A mirror cannot be kept
 * in step by intending to; the one thing that keeps two surfaces agreeing is
 * having one definition.
 */

import type { CSSProperties, ReactNode } from "react";
import { parseJdBlocks } from "@/lib/jdBlocks";

/** Padding inside a main content card: the header, "Job details", the description. */
export const jobCardPad: CSSProperties = { padding: "24px 28px" };

/** A card's heading. */
export const jobCardHeading: CSSProperties = {
  fontSize: 16, fontWeight: 700, color: "var(--text)", margin: "0 0 14px",
};

/**
 * A job action — Apply, Match your résumé, Generate prep kit.
 *
 * The 44px floor is the touch-target bar this repo holds elsewhere, and it is
 * the reason these are shared rather than copied: the public page had it and
 * the in-app pane, sizing by padding alone, came out under it. For a rail
 * button, spread `{ ...jobActionPrimary, width: "100%" }`.
 */
const ACTION: CSSProperties = {
  display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7,
  minHeight: 44, padding: "0 22px", borderRadius: 10, border: "none", cursor: "pointer",
  fontSize: 14, fontWeight: 600, textDecoration: "none", boxSizing: "border-box",
};

export const jobActionPrimary: CSSProperties = {
  ...ACTION,
  // --accent is a FILL here, so the text is --on-fill and never a raw #fff: the
  // hue tokens invert between themes, so one hardcoded foreground cannot be
  // right in both (DESIGN.md §2).
  background: "var(--accent)", color: "var(--on-fill)",
};

export const jobActionSecondary: CSSProperties = {
  ...ACTION,
  background: "var(--surface)", color: "var(--text)", border: "1px solid var(--border)",
};

// Inline icons, 1.7 stroke, no emoji.
export const IconPin = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden style={{ flexShrink: 0 }}><path d="M12 21s7-5.4 7-11a7 7 0 10-14 0c0 5.6 7 11 7 11Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" /><circle cx="12" cy="10" r="2.4" stroke="currentColor" strokeWidth="1.7" /></svg>
);
export const IconExternal = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden style={{ flexShrink: 0 }}><path d="M14 5h5v5M19 5l-8 8M19 13v5a1 1 0 01-1 1H6a1 1 0 01-1-1V6a1 1 0 011-1h5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

export function JobChip({ children, tone }: { children: ReactNode; tone?: "green" | "amber" }) {
  const green = tone === "green";
  const amber = tone === "amber";
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", padding: "5px 11px", borderRadius: 8,
      fontSize: 13, fontWeight: 600, lineHeight: 1.3,
      background: green
        ? "color-mix(in srgb, #16a34a 13%, transparent)"
        : amber
          ? "color-mix(in srgb, #c4793a 14%, transparent)"
          : "var(--surface2)",
      // Text on a tint uses the -ink token (DESIGN.md §2); a raw #16a34a on its
      // own tint is about 3:1.
      color: green ? "var(--green-ink)" : amber ? "var(--amber-ink, #b45309)" : "var(--text)",
      border: green
        ? "1px solid color-mix(in srgb, #16a34a 28%, transparent)"
        : amber
          ? "1px solid color-mix(in srgb, #c4793a 36%, transparent)"
          : "1px solid var(--border)",
    }}>{children}</span>
  );
}

/** A labeled row ("Pay", "Job type", …) in the "Job details" block. */
export function JobFact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <div style={{ fontSize: 13, fontWeight: 600, color: "var(--muted)", marginBottom: 6 }}>{label}</div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>{children}</div>
    </div>
  );
}

/** Renders a description as real headings, paragraphs and bullet lists. */
export function JobDescriptionBlocks({ text }: { text: string }) {
  const blocks = parseJdBlocks(text);
  if (!blocks.length) {
    return <p style={{ margin: 0, fontSize: 14, color: "var(--muted)" }}>No description available for this posting.</p>;
  }
  return (
    <div style={{ fontSize: 14, lineHeight: 1.62, color: "var(--muted)" }}>
      {blocks.map((b, i) => {
        if (b.type === "heading") {
          return (
            <h3 key={i} style={{ fontSize: 14, fontWeight: 700, color: "var(--text)", margin: i === 0 ? "0 0 6px" : "18px 0 6px" }}>
              {b.text}
            </h3>
          );
        }
        if (b.type === "list") {
          return (
            <ul key={i} style={{ margin: "0 0 12px", paddingLeft: 20, listStyle: "disc" }}>
              {b.items.map((it, j) => (
                <li key={j} style={{ margin: "0 0 6px", lineHeight: 1.55 }}>{it}</li>
              ))}
            </ul>
          );
        }
        return <p key={i} style={{ margin: "0 0 10px" }}>{b.text}</p>;
      })}
    </div>
  );
}
