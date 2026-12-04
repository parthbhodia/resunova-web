/**
 * The small chrome a blog post card wears: its tag pill and its meta line.
 *
 * Shared rather than duplicated because the blog index and the "Continue
 * reading" rail describe the SAME object, and two hand-maintained copies of one
 * look drift — the lesson the landing template gallery already taught this repo
 * (four cards for five presets, invisible because a missing card looks exactly
 * like a smaller set). One definition means a pill restyled here restyles both.
 */

import { formatPublishedAt, type BlogPostMeta } from "@/lib/atsBlogPosts";

/**
 * ⚠️ `--accent-ink`, NOT `--accent`. This pill shipped on `--accent` over
 * `--accent-bg`, which measures **4.46:1 in light mode** — under AA for 11px
 * text. The token's own definition in `globals.css` already says so
 * (`--accent-ink: #0559c7; /* ... --accent is 4.46:1 there *\/`), so the number
 * was known and the pill simply never used it. Measured after: 7.2:1 light,
 * 5.31:1 dark. DESIGN.md states the rule flatly — text on a tint uses `-ink`,
 * always — and this was the counterexample sitting on the blog index.
 */
export function TagPill({ tag }: { tag: string }) {
  return (
    <span
      style={{
        fontSize: 11,
        fontWeight: 700,
        letterSpacing: "0.07em",
        textTransform: "uppercase",
        color: "var(--accent-ink)",
        background: "var(--accent-bg)",
        borderRadius: 999,
        padding: "3px 8px",
        whiteSpace: "nowrap",
      }}
    >
      {tag}
    </span>
  );
}

/**
 * Date · read time. `showDate` is off in the related rail: three dates stacked
 * beside three titles read as a changelog, and what a reader deciding where to
 * go next wants from this line is the length, not the age.
 */
export function PostMetaLine({ post, showDate = true }: { post: BlogPostMeta; showDate?: boolean }) {
  const date = showDate ? formatPublishedAt(post.publishedAt) : null;
  return (
    <div style={{ fontSize: 12, color: "var(--dim)", display: "flex", alignItems: "center", gap: 8 }}>
      {date ? <time dateTime={post.publishedAt}>{date}</time> : null}
      {date ? <span aria-hidden>·</span> : null}
      <span>{post.readMinutes} min read</span>
    </div>
  );
}
