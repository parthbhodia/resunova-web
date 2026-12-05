"use client";

/**
 * One work queue, not three surfaces.
 *
 * Gaps, keywords and polish render as a single prioritized list with one
 * outcome-segmented progress bar. Presentational: the caller owns the pass
 * (which items flip to which terminal state) and the actions; this component
 * guarantees every item's state and reason are visible — a capped item reads
 * "queued", never silently "missing".
 */

import React, { useState } from "react";
import { FS, FW } from "@/lib/typography";
import { gapFixAppendDelta } from "@/lib/gapFixAppendDelta";
import type { QueueItem, QueueKind } from "@/lib/tailorWorkQueue";
import { groupQueueBySeverity, queueCounts, type QueueTone } from "@/lib/tailorWorkQueue";
import type { QueueVerdict, SourcedQueueItem } from "@/lib/tailorRequirementQueue";
import { isCredentialRequirement } from "@/lib/degreeRequirement";

/** The applied line, with the added words highlighted when it is a clean
 *  append — the same treatment the fix flow's version picker uses, so the
 *  receipt reads like the thing the user approved. */
function AppliedChangeText({ change }: { change: { before: string; after: string } }) {
  const delta = gapFixAppendDelta(change.before, change.after);
  if (delta.kind !== "append") return <>{change.after}</>;
  return (
    <>
      {change.after.slice(0, delta.addedStart)}
      <mark
        style={{
          background: "var(--green-bg, rgba(5,150,105,0.12))",
          color: "inherit",
          borderRadius: 5,
          padding: "0 3px",
          fontWeight: FW.semibold,
          boxDecorationBreak: "clone",
          WebkitBoxDecorationBreak: "clone",
        }}
      >
        {change.after.slice(delta.addedStart, delta.addedEnd)}
      </mark>
      {change.after.slice(delta.addedEnd)}
    </>
  );
}

/** What the row's trailing action says, per state. Null = no action. */
export type QueueItemAction =
  | "view_change"
  | "review"
  | "add_to_summary"
  | "fix"
  | "tell_us"
  | "whats_this"
  | "add_education"
  | "reconsider"
  | "no_action"
  | "no_fabrication";

/**
 * An open employer-context row the posting's own requirement list types as
 * domain knowledge. Such a row can be ticked for "Improve selected", which
 * the server answers with a sentence for the summary when the résumé does
 * not show that field (tailor/domain_line.py).
 *
 * Untyped context rows ("advertisers", "object-oriented programming") stay
 * unselectable: the rater files any employer word there, and a sentence of
 * aim built from "advertisers" says nothing. The server accepts both; the
 * page is stricter on purpose, because ticking is what makes the pass write.
 */
/**
 * Undo on an applied row, two steps like the change list's, so a stray click
 * does not take back work. Founder, 2026-12-05: "there is no way to undo it ?"
 * Undo existed only in the change list below the queue.
 */
function RowUndo({ onUndo }: { onUndo: () => void }) {
  const [asking, setAsking] = React.useState(false);
  const link: React.CSSProperties = {
    border: 0, background: "none", padding: 0, cursor: "pointer", fontSize: FS.small,
    textDecoration: "underline", textUnderlineOffset: 3,
  };
  return (
    <span style={{ display: "flex", gap: 12, alignItems: "baseline", marginTop: 6 }}>
      {asking ? (
        <>
          <button type="button" style={{ ...link, color: "var(--red-ink, #b42318)", fontWeight: FW.semibold }} onClick={onUndo}>
            Undo it
          </button>
          <button type="button" style={{ ...link, color: "var(--muted)" }} onClick={() => setAsking(false)}>
            Keep it
          </button>
        </>
      ) : (
        <button type="button" style={{ ...link, color: "var(--accent-ink, var(--accent))" }} onClick={() => setAsking(true)}>
          Undo this change
        </button>
      )}
    </span>
  );
}

export function isFieldRow(it: QueueItem): boolean {
  if (it.kind !== "contextual" || it.status !== "queued") return false;
  return (it.reqType ?? "").trim().toLowerCase() === "domain_knowledge";
}

export function itemAction(
  it: QueueItem,
  /** Present on scorer rows. Absent ⇒ unchanged behaviour for legacy callers. */
  verdict?: QueueVerdict,
): QueueItemAction | null {
  // A covered requirement has nothing to do to it, and the mockup says so out
  // loud rather than leaving an empty gutter where every other row has a
  // control — the same reason the contextual rows carry an information mark.
  if (it.status === "covered") return "no_action";
  if (it.status === "applied") return "view_change";
  if (it.status === "needs_review") return "review";
  if (it.status === "ignored") return "reconsider";
  // A row the pass could not write used to end here with no control. The
  // reason it could not be written is that the résumé did not say enough,
  // and the user is the one who can say more. A credential still goes
  // through the honesty routing below rather than to a bullet form.
  if (it.status === "not_coverable") {
    if (it.kind === "contextual") return "whats_this";
    if (isCredentialRequirement(it.name)) {
      return verdict === "partial" || verdict === "covered" ? "add_education" : "no_fabrication";
    }
    return "tell_us";
  }
  if (it.kind === "contextual") return "whats_this";
  // A credential cannot be evidenced by rewriting an experience bullet, so it
  // never goes to the bullet fixer. Offered a degree, the model does not
  // decline -- it rewrites something unrelated and invents a justification.
  // Which side of the line the row falls on is the whole honesty question:
  // `partial` means the résumé HAS it and the scanner cannot see the wording,
  // so surfacing it in Education is true. `not_evidenced` means they do not
  // have it, and offering to add it would be offering to fabricate a
  // credential -- the one thing this product must never do.
  if (isCredentialRequirement(it.name)) {
    return verdict === "partial" || verdict === "covered" ? "add_education" : "no_fabrication";
  }
  return "fix";
}

/** Severity tones. The fallbacks matter: these vars are defined per theme, and
 *  a missing one would otherwise render the stripe transparent. */
const TONE_COLOR: Record<QueueTone, string> = {
  crit: "var(--red-ink, #b42318)",
  warn: "var(--amber-ink, #b45309)",
  muted: "var(--muted)",
  good: "var(--green-ink, #16a34a)",
};

/**
 * Band strip fills.
 *
 * Alpha tints, never opaque hex. An opaque light fill is invisible in dark mode
 * and takes the band's own text down with it; a tint composites over whatever
 * surface it lands on and stays legible in both themes. The `--*-bg` variables
 * are the alpha ones — `--*-ink` are the opaque text colours and must not be
 * used as a background.
 */
const TONE_BAND_BG: Record<QueueTone, string> = {
  crit: "var(--red-bg, rgba(220,38,38,0.10))",
  warn: "var(--amber-bg, rgba(180,83,9,0.10))",
  muted: "var(--surface-2, rgba(127,127,127,0.08))",
  good: "var(--green-bg, rgba(22,163,74,0.10))",
};

/**
 * Roughly where a title stops fitting the rail on one line.
 *
 * An approximation on purpose. Knowing whether CSS actually clipped a given
 * string means measuring after layout, and a resize observer per row to pick
 * between two words of button copy is not worth what it costs. Erring long is
 * the safe direction: a title just under the threshold reads "Why this matters"
 * and shows its detail, which is right either way.
 */
const LONG_TITLE_CHARS = 46;

export function isLongTitle(name: string): boolean {
  return name.trim().length > LONG_TITLE_CHARS;
}

/** Exported so the refusal copy can be pinned; see credentialRouting.test. */
export const ACTION_LABEL: Record<QueueItemAction, string> = {
  view_change: "See it",
  review: "Review",
  add_to_summary: "Add to summary",
  fix: "Fix this",
  tell_us: "Tell us about it",
  whats_this: "What's this?",
  add_education: "Add to education",
  reconsider: "Reconsider",
  no_action: "No action",
  // Not "No action", and not "We won't add this" either. This row is the
  // honesty pipeline made visible: the product declines to fabricate a
  // credential, which is the one thing it must never do. The first label said
  // exactly that and read as a scolding (founder, verbatim: "why tf are you
  // being so direct"). The refusal is non-negotiable; the WORDS frame it as
  // what it is, a protection. The detail line under the row carries the why.
  no_fabrication: "Skipped to protect you",
};

/**
 * A keyword is a different job from a gap, so it gets a different verb.
 *
 * "Fix this" on a row whose whole content is the word `gRPC` overstates the
 * work: nothing is broken, a term is missing from a bullet that already
 * describes the work. "Add" says the size of it.
 */
function actionLabel(action: QueueItemAction, it: QueueItem): string {
  if (action === "fix" && it.kind === "keyword") return "Add";
  return ACTION_LABEL[action];
}

/** "A", "A and B", "A, B and C". */
function joinBandNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** The claim, in the user's words. */
const VERDICT_LABEL: Record<QueueVerdict, string> = {
  partial: "Partial match",
  // Reserved for a credential extraction itself typed as one, where
  // degreeRequirementSatisfied has separately read the résumé and found nothing
  // that qualifies. That is a claim about the candidate and it is earned.
  not_evidenced: "Not evidenced",
  // Everything else the keyword scanner missed. It is a statement about the
  // DOCUMENT, not the person: a phrase-boundary regex over four aliases written
  // by a model that never saw the résumé cannot tell that "mentored four
  // engineers and owned the platform roadmap" is technical leadership. Saying
  // "Not evidenced" there tells a qualified candidate they are not.
  not_found: "Scanner didn't find it",
  // "Keyword · fits an existing bullet" until the nature chips landed: a row
  // then read "Tool" and "Keyword" side by side — two taxonomies of one item.
  // The chip owns what the requirement IS; this pill keeps only the claim.
  keyword: "Fits an existing bullet",
  covered: "You have this",
  // The mirror of "Partial match": the words are in the résumé (the scanner
  // counts them), the substance behind them is thin. It shipped as
  // "Not evidenced" beside a note saying the scanner already matched it — a
  // contradiction a paying user quoted straight back at us.
  unbacked: "Mentioned, not proven",
};

/**
 * Verdict tone, matching the mockup's `.verdictchip[data-tone]`.
 *
 * `partial` is deliberately NOT crit. It means the résumé already demonstrates
 * the requirement and only the wording is off, which is the best news any open
 * row can carry; printing it in the band's alarm colour would tell someone they
 * are missing something they have.
 */
const VERDICT_TONE: Record<QueueVerdict, "crit" | "warn" | "good"> = {
  partial: "warn",
  not_evidenced: "crit",
  // Amber, not crit, for the same reason `partial` is. Red is reserved for a
  // claim we have actually established; a scanner missing a phrase is a wording
  // problem until something that read the résumé says otherwise.
  not_found: "warn",
  keyword: "warn",
  covered: "good",
  // Amber: the term is present and counted — the work is strengthening a
  // claim, not closing a screen-out risk. Red here restates the exact
  // over-alarm the band move takes away.
  unbacked: "warn",
};

/**
 * A verdict is a PILL, not a coloured word.
 *
 * Rendered as bare tinted text it read as an annotation on the title rather
 * than a state the row is in, which is most of why the queue looked like a
 * list of complaints instead of a set of cards you act on. The border is what
 * does the work: a background alone is a highlight, a background inside a
 * border is a badge.
 *
 * `color-mix` keeps the border derived from the same ink rather than adding a
 * third hard-coded colour per tone to maintain across two themes.
 */
const VERDICT_INK = {
  crit: "var(--red-ink, #b42318)",
  warn: "var(--amber-ink, #b45309)",
  good: "var(--green-ink, #16a34a)",
} as const;
const VERDICT_BG = {
  crit: "var(--red-bg, rgba(220,38,38,0.10))",
  warn: "var(--amber-bg, rgba(180,83,9,0.10))",
  good: "var(--green-bg, rgba(22,163,74,0.10))",
} as const;

/**
 * The nature chip: what KIND of ask this row is (Language · Degree ·
 * Qualification …), from the requirement's own extraction type. Founder-asked
 * 2026-08-15: "add the chips on why language, qualification was needed here."
 *
 * Deliberately QUIET — muted ink, neutral border, no tint — because the
 * verdict pill beside it carries the row's judgement and two tinted chips on
 * one line are two claims shouting (the §3b in-app pressure). And it is a
 * SPAN, never a button: the dimension chips died as a second filter taxonomy,
 * and this must not grow back into one.
 */
const NATURE_CHIP_STYLE: React.CSSProperties = {
  fontSize: FS.caption,
  fontWeight: FW.semibold,
  borderRadius: 5,
  padding: "2px 7px",
  color: "var(--muted)",
  background: "none",
  border: "1px solid var(--border)",
  whiteSpace: "nowrap",
  flex: "none",
};

/**
 * "×4 in posting" — the employer's own emphasis, counted from the JD (the
 * Jobscan pattern, founder-approved via the tailor-v8 mockup). Dashed border
 * separates a MEASUREMENT about the posting from the nature chip's label and
 * the verdict pill's claim about the résumé.
 */
const FREQ_CHIP_STYLE: React.CSSProperties = {
  fontSize: FS.caption,
  fontWeight: FW.semibold,
  fontVariantNumeric: "tabular-nums",
  borderRadius: 5,
  padding: "2px 7px",
  color: "var(--muted)",
  background: "none",
  border: "1px dashed var(--border)",
  whiteSpace: "nowrap",
  flex: "none",
};

/**
 * The Rezi-style checklist strip: the match block's own counted-of-total,
 * drawn as dots that fill as fixes apply. SAME numbers, one provenance — this
 * never computes its own count, and the caller must render it only on a LIVE
 * recount (the fallback path's rater counts are a different dataset, the
 * two-numbers bug the ATS tile already refuses to mix).
 *
 * Dots cap at 48: past that a dot stops being readable as a unit and the
 * count text carries the fact alone.
 */
export function RequirementChecklist({
  counted,
  total,
  working,
}: {
  counted: number;
  total: number;
  working?: boolean;
}) {
  if (!(total > 0) || counted < 0 || counted > total) return null;
  const drawDots = total <= 48;
  return (
    <div
      data-testid="requirement-checklist"
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "8px 11px",
        border: "1px solid var(--border)",
        borderRadius: 8,
        marginBottom: 10,
        background: "var(--surface, var(--card))",
      }}
    >
      <span style={{ fontSize: FS.caption, fontWeight: FW.bold, whiteSpace: "nowrap" }}>
        Requirements
      </span>
      {drawDots ? (
        <span style={{ display: "flex", flexWrap: "wrap", gap: 4, minWidth: 0 }} aria-hidden>
          {Array.from({ length: total }, (_, i) => {
            const done = i < counted;
            // The ring marks "one of these is being worked" — it sits on the
            // first open dot and claims nothing about WHICH requirement,
            // because the dots carry no identity.
            const ringed = Boolean(working) && i === counted;
            return (
              <span
                key={i}
                data-dot={done ? "done" : ringed ? "working" : "open"}
                style={{
                  width: 11,
                  height: 11,
                  borderRadius: "50%",
                  border: done
                    ? "1.5px solid var(--green-ink, #16a34a)"
                    : ringed
                      ? "1.5px solid var(--accent)"
                      : "1.5px solid var(--border)",
                  background: done ? "var(--green-bg, rgba(22,163,74,0.10))" : "none",
                  boxShadow: ringed ? "0 0 0 2px color-mix(in srgb, var(--accent) 22%, transparent)" : undefined,
                  flex: "none",
                }}
              />
            );
          })}
        </span>
      ) : null}
      <span style={{ marginLeft: "auto", fontSize: FS.caption, color: "var(--muted)", whiteSpace: "nowrap" }}>
        <b style={{ color: "var(--text)", fontVariantNumeric: "tabular-nums" }}>
          {counted} of {total}
        </b>{" "}
        counted
      </span>
    </div>
  );
}

function verdictChipStyle(v: QueueVerdict): React.CSSProperties {
  const tone = VERDICT_TONE[v];
  const ink = VERDICT_INK[tone];
  return {
    // 11px, not 10. This chip is the row's entire claim — whether the user has
    // the thing, nearly has it, or does not — and 10px is under the legibility
    // floor for functional text. Being on the size ramp does not exempt it:
    // that argument launders the token, not the problem.
    fontSize: FS.caption,
    fontWeight: FW.bold,
    borderRadius: 5,
    padding: "2px 7px",
    color: ink,
    background: VERDICT_BG[tone],
    border: `1px solid color-mix(in srgb, ${ink} 30%, transparent)`,
    whiteSpace: "nowrap",
    flex: "none",
  };
}

/**
 * The row action, as a button rather than a link.
 *
 * A bare blue word beside a bare grey word is two pieces of text, and nothing
 * on screen says which of them is clickable. The border is the affordance.
 */
const ROW_ACTION_STYLE: React.CSSProperties = {
  border: "1px solid var(--border)",
  background: "var(--surface, transparent)",
  color: "var(--text)",
  borderRadius: 8,
  padding: "6px 11px",
  fontSize: FS.small,
  fontWeight: FW.semibold,
  cursor: "pointer",
  whiteSpace: "nowrap",
  lineHeight: 1.2,
};

function StatusDot({ status, working }: { status: QueueItem["status"]; working: boolean }) {
  // `tq-dot` transitions the colours, so a row going queued → applied changes
  // state visibly instead of teleporting.
  const base: React.CSSProperties = {
    width: 16,
    height: 16,
    borderRadius: 999,
    border: "1.5px solid var(--border)",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: FS.micro,
    fontWeight: FW.extrabold,
    flexShrink: 0,
    marginTop: 2,
  };
  if (working) {
    return (
      <span
        aria-label="working"
        className="rn-queue-spin tq-dot"
        style={{ ...base, borderColor: "var(--accent)", borderTopColor: "transparent" }}
      />
    );
  }
  if (status === "applied") {
    return (
      <span aria-label="applied" className="tq-dot" style={{ ...base, background: "var(--green-ink, #16a34a)", borderColor: "var(--green-ink, #16a34a)", color: "var(--on-fill, #fff)" }}>
        ✓
      </span>
    );
  }
  if (status === "needs_review") {
    return (
      <span aria-label="needs review" className="tq-dot" style={{ ...base, borderColor: "var(--amber-ink, #b45309)", color: "var(--amber-ink, #b45309)" }}>
        !
      </span>
    );
  }
  if (status === "not_coverable") {
    return (
      <span aria-label="not coverable" className="tq-dot" style={{ ...base, color: "var(--muted)" }}>
        –
      </span>
    );
  }
  if (status === "ignored") {
    return (
      <span aria-label="ignored" className="tq-dot" style={{ ...base, color: "var(--muted)", opacity: 0.7 }}>
        –
      </span>
    );
  }
  return <span aria-label="queued" className="tq-dot" style={base} />;
}

export function TailorWorkQueue({
  items,
  workingId,
  workingIds,
  passRan,
  fixAllBusy,
  onFixAll,
  onFixSelected,
  onItemAction,
  onDownload,
  onInterviewPrep,
  expandedIds,
  renderExpansion,
  appliedChangeFor,
  undoFor,
  onSeeInResume,
  canSeeInResume,
}: {
  items: readonly QueueItem[];
  /** Item currently being processed by the pass, if any. */
  workingId?: string | null;
  /** Several items in flight at once (wave-based passes spin a whole batch). */
  workingIds?: ReadonlySet<string>;
  /** A full pass has completed — show the finish line when nothing is open. */
  passRan?: boolean;
  fixAllBusy?: boolean;
  onFixAll?: () => void;
  /** Run one honest rewrite pass for only the selected open rows. */
  onFixSelected?: (items: readonly QueueItem[]) => void;
  onItemAction?: (item: QueueItem, action: QueueItemAction) => void;
  onDownload?: () => void;
  /** Finish-line handoff into interview prep, carrying this run's resume + JD. */
  onInterviewPrep?: () => void;
  /** Rows whose inline fix flows are open — PLURAL. One slot meant opening a
   *  second row's fix silently destroyed the first row's loaded suggestions. */
  expandedIds?: ReadonlySet<string>;
  /** Render the expansion for one open row. Called only for ids in
   *  `expandedIds`, so each row's flow keeps its own state. */
  renderExpansion?: (item: QueueItem) => React.ReactNode;
  /**
   * The actual change behind an applied row, when the caller can locate it.
   * Drives two honesty features on the receipt: the expanded detail shows the
   * before/after instead of a bare "Fix applied", and "See it" renders only
   * when there is something to see — a button that silently no-ops was the
   * field report ("it says applied but when i click on it i cant find it").
   * `null` = this fix's text is no longer independently visible (a later fix
   * rewrote the same line); `undefined` (prop absent) = legacy caller, render
   * as before.
   */
  appliedChangeFor?: (name: string) => { before: string; after: string } | null;
  /** Undo for an applied row, where the row is; null when it has no change to undo. */
  undoFor?: (name: string) => (() => void) | null;
  /**
   * "See it in your résumé →" on rows whose TERM is already in the document
   * (the Teal pattern, founder-approved via the tailor-v8 mockup). Scrolls
   * and flashes the preview bullet, reusing the applied-receipt machinery.
   */
  onSeeInResume?: (item: QueueItem) => void;
  /**
   * Whether a See-it target actually resolves for this row. The link renders
   * ONLY when true: a link that scrolls nowhere is a dead click, and for a
   * `partial` row the words genuinely may not be there — that being the row's
   * whole point. Applied receipts keep their own See-it action instead.
   */
  canSeeInResume?: (item: QueueItem) => boolean;
}) {
  const [showAll, setShowAll] = useState(false);
  const [detailIds, setDetailIds] = useState<Set<string>>(() => new Set());
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const c = queueCounts(items);
  // Covered rows are not work, so they must not dilute the work bar: with
  // them in the denominator a queue where everything was applied would still
  // render part-empty.
  const workTotal = Math.max(1, c.total - c.covered);
  const seg = (n: number) => `${(n / workTotal) * 100}%`;
  const finished = Boolean(passRan) && c.open === 0;
  const filtered = items;
  // Band FIRST, cap SECOND. The old order sliced the flat list to five rows
  // before grouping, so a posting with seven blockers rendered two of them and
  // printed "2" in the header, and the other two bands did not exist until you
  // found a button. Every work row is now visible by default; only the two
  // advisory bands collapse, each behind its own control.
  const groups = groupQueueBySeverity(filtered, showAll);
  const hiddenCount = groups.reduce((n, g) => n + g.hidden, 0);
  // Rows the collapse control governs. Only ever the advisory bands, so the
  // "collapse" affordance disappears when there is nothing to collapse rather
  // than offering to hide work.
  const collapsibleTotal = filtered.filter(
    (it) => it.status === "covered" || it.kind === "contextual" || it.band === "stronger",
  ).length;
  const hiddenBandNames = groups.filter((g) => g.hidden > 0).map((g) => g.label);
  // Credentials are excluded for the same reason contextual rows are: the pass
  // skips them by design (no bullet rewrite can evidence a degree), so counting
  // them makes the button promise work it will not attempt. Ticking a degree
  // and pressing Improve did nothing at all, which reads as a dead button.
  // Their own "Add to education" action is unaffected.
  const isSelectable = (it: QueueItem) =>
    it.status === "queued" && it.kind !== "contextual" && !isCredentialRequirement(it.name);
  const selectable = filtered.filter(isSelectable);
  // Open rows a bulk pass deliberately skips. Named here so the header can say
  // so rather than leaving the user to notice the count not adding up.
  // A field row (the employer's field) is never swept up by the default pass
  // or by a band's "All", but it can be ticked: the pass then answers it with
  // a sentence for the summary (founder, 2026-12-05).
  const selected = filtered.filter(
    (it) => (isSelectable(it) || isFieldRow(it)) && selectedIds.has(it.id),
  );

  /**
   * The ranking, which used to live up in the score card.
   *
   * Two counts, two different jobs. `blockersOpen` is what the BAND has open
   * and is what the header's sentence describes; `blockerTargets` is what a
   * bulk pass will actually attempt, and is what the BUTTON counts. They can
   * differ — a credential is an open blocker no rewrite can evidence — and the
   * honest split is that a label describes the situation while a control names
   * what it will do. Reconciling them by picking one number for both would
   * either promise work we will not attempt or hide a blocker from the count.
   *
   * The blocker band's cap is Infinity, so `group.items` is the whole band.
   */
  const blockerGroup = groups.find((g) => g.band === "blocker");
  const blockersOpen = blockerGroup?.open ?? 0;
  const otherOpen = Math.max(0, c.open - blockersOpen);
  const blockerIds = new Set((blockerGroup?.items ?? []).map((it) => it.id));
  const blockerTargets = selectable.filter((it) => blockerIds.has(it.id));

  /**
   * One decision at a time.
   *
   * The queue routinely opens with nineteen rows, nineteen checkboxes and
   * nineteen Fix buttons, all rendered at the same weight — so the first thing
   * asked of someone who has just arrived is to triage. Nothing is hidden to
   * fix that (hiding work is the bug this queue exists to end); instead the
   * primary control targets the band that can actually cost you the screen, and
   * only widens to the rest once those are handled. The per-row actions and the
   * selection path are untouched, so nothing is taken away.
   */
  // "Could be stronger" rows are opt-in one at a time; the default pass never
  // sweeps them up.
  const defaultTargets = selectable.filter((it) => it.band !== "stronger");
  const bulkTarget = selected.length > 0
    ? selected
    : blockerTargets.length > 0
      ? blockerTargets
      : defaultTargets;
  const bulkCount = defaultTargets.length || c.open;
  const bulkLabel = fixAllBusy
    ? "Improving…"
    : selected.length > 0
      ? `Improve selected (${selected.length})`
      // "Blockers" was a lie while this button covered the blocker AND keyword
      // bands — it sat above a blocker band of two saying it would improve six.
      // It is true now because the target set IS the blocker band. Do not widen
      // the target without widening the word back to "gaps".
      : blockerTargets.length > 0
        ? `Fix ${blockerTargets.length} blocker${blockerTargets.length === 1 ? "" : "s"}`
        : `Improve ${bulkCount} gap${bulkCount === 1 ? "" : "s"}`;

  // An instruction, deliberately not the band's label. The same sentence in the
  // header and in the strip directly beneath it is the twice-in-a-row failure
  // that moved this count out of the queue card in the first place; a header
  // that says what to do above a strip that says what the rows are gives the
  // two elements different jobs.
  const headline = c.open === 0
    ? "All reviewed"
    : blockersOpen > 0
      // Same word as the button, singular and plural alike. Two spellings of
      // one idea on one screen is its own bug.
      ? `Start with the blocker${blockersOpen === 1 ? "" : "s"}`
      : `${otherOpen} gap${otherOpen === 1 ? "" : "s"} left to review`;
  const headlineDetail = c.open === 0
    ? null
    : blockersOpen > 0
      // Describes the POSTING, not the candidate.
      //
      // This read "...that your résumé does not evidence yet", which makes the
      // exact claim the row chips are no longer allowed to make — and made it
      // for the whole band at once, including rows where all we know is that a
      // keyword scanner missed a phrase. A header cannot assert what the rows
      // under it are refusing to assert.
      ? `${blockersOpen} hard requirement${blockersOpen === 1 ? "" : "s"} this posting screens on.${
          otherOpen > 0 ? ` The other ${otherOpen} can wait.` : ""
        }`
      // "Could get you filtered out" is a claim about hard requirements.
      // Reusing it for the rest would tint everything red, which is what the
      // bands exist to avoid.
      : "Smaller gaps. Worth closing, none of them a hard requirement.";

  const toggleSelected = (id: string) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Band-scoped, both directions. Selecting all in "Worth adding" must not
  // touch a blocker the user deliberately left unticked, and its "Clear" must
  // not throw away a selection made in another band — per-band control is the
  // entire point of putting the switch on the band instead of the card.
  const setBandSelected = (rows: readonly QueueItem[], on: boolean) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      for (const it of rows) {
        if (on) next.add(it.id);
        else next.delete(it.id);
      }
      return next;
    });
  };


  const toggleDetail = (id: string) => {
    setDetailIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div style={{ border: "1px solid var(--border)", borderRadius: 14, overflow: "hidden", background: "var(--card)" }}>
      {/* The "Keep every claim true" banner is gone (mockup v7).
       *
       * It was the loudest element at the top of the list and said what the red
       * stripe on every blocker row and the exclusion note below already say.
       * Three restatements of one idea competing for the same glance is how the
       * warning stops being read at all.
       *
       * ⚠️ The banner BELOW is a different thing and is not that one coming
       * back. That was a warning repeating the stripes; this is a count and a
       * triage instruction — how many rows are pass/fail, and that the rest can
       * wait. Nothing else on the page says which band to start with: the
       * headers name each band, they do not rank them. It hides entirely at
       * zero blockers, so it can never be a red bar over a clean queue. */}
      {/* ⚠️ The gap-count banner lives in TailorQueuePanel, ABOVE the score
       * tiles, not here. Rendered inside this card it sat directly above the
       * "Could get you filtered out" band header and printed that sentence
       * twice in a row, which is the restatement the v7 note above is about.
       * Adjacency is what turned information into noise, so the fix was
       * distance rather than different words. */}
      <div style={{ padding: "16px 16px 15px", display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div style={{ minWidth: 0, flex: "1 1 220px" }}>
          <div style={{ fontSize: FS.bodyLg, fontWeight: FW.bold, letterSpacing: "-0.01em" }}>
            {headline}
          </div>
          {headlineDetail ? (
            <p style={{ margin: "3px 0 0", fontSize: FS.small, color: "var(--muted)", lineHeight: 1.45, maxWidth: "46ch" }}>
              {headlineDetail}
            </p>
          ) : null}
          {/* No "N employer-context items below aren't included" chip here.
              It narrated bookkeeping: those rows are no longer counted as
              open (queueCounts), the header and the button therefore agree,
              and the advisory band below already labels what its rows are.
              HOUSE RULE: don't announce an exclusion — make the numbers
              honest and say nothing. */}
        </div>
        {onFixAll ? (
          <button
            type="button"
            // The button names a count; it has to attempt exactly that set.
            // Falling through to onFixAll() with no argument let the caller
            // re-derive the work from a NARROWER list than the one on screen,
            // so "Improve 19 blockers" attempted three.
            onClick={() => {
              if (onFixSelected && bulkTarget.length > 0) onFixSelected(bulkTarget);
              else onFixAll();
            }}
            disabled={fixAllBusy || c.open === 0}
            style={{
              background: "var(--accent)",
              color: "var(--on-fill, #fff)",
              border: 0,
              borderRadius: 8,
              fontSize: FS.body,
              fontWeight: FW.bold,
              padding: "8px 14px",
              cursor: fixAllBusy || c.open === 0 ? "default" : "pointer",
              opacity: fixAllBusy || c.open === 0 ? 0.6 : 1,
            }}
          >
            {/* "all" was a lie whenever a contextual row was open: the pass
                skips those by design. Naming what it actually operates on
                keeps the button honest without needing a footnote. See
                `bulkLabel` for why "blockers" is true again. */}
            {bulkLabel}
          </button>
        ) : null}
      </div>

      {/* Outcome-segmented progress — states, not a spinner. */}
      <div aria-hidden style={{ display: "flex", height: 6, background: "var(--surface-2, rgba(127,127,127,0.12))" }}>
        <span style={{ width: seg(c.applied), background: "var(--green-ink, #16a34a)", transition: "width .3s ease" }} />
        <span style={{ width: seg(c.needsReview), background: "var(--amber-ink, #b45309)", transition: "width .3s ease" }} />
        <span style={{ width: seg(c.notCoverable + c.ignored), background: "var(--muted)", opacity: 0.5, transition: "width .3s ease" }} />
      </div>
      {/* Hidden until one of these is actually nonzero.
       *
       * On a fresh scan it read "0 added · 0 need review · 0 left out · N to
       * review", which is three zeroes and a restatement of the "N to review"
       * already in the header two lines above. A row that only ever says
       * nothing on first sight teaches the user to skip that part of the
       * panel, including later when it does carry news. */}
      {c.applied + c.needsReview + c.notCoverable + c.ignored > 0 ? (
        <div style={{ display: "flex", gap: 14, padding: "7px 14px 0", fontSize: FS.caption, color: "var(--muted)", fontVariantNumeric: "tabular-nums" }}>
          {/* Each slot appears only once it has news. The row used to spend
              three of its four slots on zeroes the moment ANY one of them went
              nonzero, so "1 added" arrived flanked by "0 need review · 0 left
              out" — noise in the one place progress should read. */}
          {c.applied > 0 ? <span><b style={{ color: "var(--text)" }}>{c.applied}</b> added</span> : null}
          {c.needsReview > 0 ? <span><b style={{ color: "var(--text)" }}>{c.needsReview}</b> need review</span> : null}
          {c.notCoverable + c.ignored > 0 ? <span><b style={{ color: "var(--text)" }}>{c.notCoverable + c.ignored}</b> left out</span> : null}
          <span><b style={{ color: "var(--text)" }}>{c.open}</b> to review</span>
        </div>
      ) : null}

      <ul style={{ listStyle: "none", margin: "6px 0 0", padding: "0 6px 4px" }}>
        {groups.length === 0 ? (
          <li style={{ padding: "10px 8px", fontSize: FS.small, color: "var(--muted)" }}>
            Nothing to add here. You&rsquo;re already covered.
          </li>
        ) : null}
        {groups.map((group) => (
          <li key={`g:${group.band}`} style={{ listStyle: "none" }}>
            {/* Grouped by what the gap costs you, not by which rater field it
                came out of. The header carries the band's tone and the count
                of what is still OPEN, so a band you have cleared reads as
                cleared instead of still accusing you. */}
            {/* v7: a tinted strip, not a hairline rule.
                The fill does the section-zoning a 1px line was straining to do,
                and it survives at a glance down a scrolling list where a thin
                rule between similar-looking rows does not. Count sits right,
                away from the label, so neither has to be read to find the
                other. */}
            <div
              className="tq-band"
              style={{
                display: "flex",
                alignItems: "baseline",
                gap: 8,
                padding: "11px 16px",
                fontSize: FS.caption,
                fontWeight: FW.extrabold,
                letterSpacing: "0.06em",
                textTransform: "uppercase",
                color: TONE_COLOR[group.tone],
                background: TONE_BAND_BG[group.tone],
              }}
            >
              {/* Select all, per band — a CHECKBOX aligned over the rows' own
                  checkbox column with "All" beside it (founder-directed; the
                  first version was an underlined "Select all" text link).
                  Rendered only when the band has at least two selectable rows
                  (one row's own checkbox already covers it). It governs only
                  SELECTABLE rows — applied receipts, covered rows, contextual
                  info rows and credentials stay out, because the bulk pass
                  would skip them anyway and a checked row the button ignores
                  is a lie. */}
              {(() => {
                if (group.band === "stronger") return null;
                const bandSelectable = group.items.filter(isSelectable);
                if (bandSelectable.length < 2) return null;
                const allSelected = bandSelectable.every((it) => selectedIds.has(it.id));
                return (
                  <label
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 8,
                      cursor: "pointer",
                      // Line the box up over the row checkboxes below: rows pad
                      // 9px and this strip pads 16px, so pull back the difference.
                      marginLeft: -7,
                      marginRight: 2,
                    }}
                  >
                    <input
                      type="checkbox"
                      aria-label={`${allSelected ? "Clear selection" : "Select all"} in ${group.label}`}
                      checked={allSelected}
                      onChange={() => setBandSelected(bandSelectable, !allSelected)}
                      style={{ width: 15, height: 15, margin: 0, accentColor: "var(--accent)", cursor: "pointer" }}
                    />
                    <span style={{ letterSpacing: 0, textTransform: "none", fontWeight: FW.bold }}>All</span>
                  </label>
                );
              })()}
              <span>{group.label}</span>
              {/* "all set" is only true when the endings were the user's. A
                  band that merely has nothing OPEN can be nineteen rows we
                  failed to write, and calling that all set is the lie the
                  green tone was also telling. */}
              <span style={{ marginLeft: "auto", letterSpacing: 0, fontWeight: FW.bold, opacity: 0.8 }}>
                {group.band === "covered"
                  // Never "all set": nothing was set. These were satisfied
                  // before the user arrived, so the honest figure is how many
                  // of them there are.
                  ? group.items.length
                  : group.open > 0
                    ? group.open
                    : group.tone === "good"
                      ? "all set"
                      : "none left to try"}
              </span>
            </div>
            <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {group.items.map((it, rowIndex) => {
          const expanded = Boolean(expandedIds?.has(it.id));
          const verdict = (it as Partial<SourcedQueueItem>).verdict;
          const action = expanded ? null : itemAction(it, verdict);
          // Present only on rows the union produced; a plain QueueItem
          // (a restored payload, a legacy caller) simply has no claim to
          // make and renders without one.
          const working = it.id === workingId || Boolean(workingIds?.has(it.id));
          const detailOpen = detailIds.has(it.id);
          const canSelect = it.status === "queued" && (it.kind !== "contextual" || isFieldRow(it));
          return (
            <li
              key={it.id}
              data-status={it.status}
              // Rows and their BAND are both <li>, so a text-based locator
              // silently resolves to the band wrapper and drives the wrong row.
              // A browser check that cannot see the row it thinks it clicked is
              // indistinguishable from a working feature.
              data-queue-row={it.name}
              className="tq-row"
              // Capped stagger: past a handful of rows the delay stops reading
              // as sequence and starts reading as lag.
              style={{ borderRadius: 9, animationDelay: `${Math.min(rowIndex, 5) * 0.03}s` }}
            >
            <div
              className="tq-rowbody"
              style={{
                display: "grid",
                gridTemplateColumns: "20px 1fr auto",
                gap: 10,
                alignItems: "start",
                padding: "9px 8px 9px 9px",
                // Square on the stripe side: a 9px radius bends the stripe into
                // a bracket instead of a bar.
                borderRadius: "0 9px 9px 0",
                // ONE stripe on screen at a time, and it means "this row is
                // what you are doing now".
                //
                // It used to run down every row in the tone of its band. The
                // justification was that severity should survive greyscale and
                // colour-blind vision — but a red 3px bar versus an amber 3px
                // bar in the same position is still colour-only, so it never
                // did that job. What actually carries severity without colour
                // is the labelled band the row sits in, and the verdict chip's
                // words. The stripe was a third copy of one idea, repeated
                // nineteen times, and it is most of why this screen read as a
                // wall of alarm.
                borderLeft: working || expanded ? "3px solid var(--accent)" : "3px solid transparent",
                // An open row is tinted and takes the accent stripe, so the
                // confirm flow below it reads as belonging to that row rather
                // than floating between two. Same treatment as `working`,
                // because both mean "this row is what you are doing now".
                background: working || expanded
                  ? "var(--accent-bg, rgba(9,105,218,0.11))"
                  : undefined,
              }}
            >
              {canSelect && !working ? (
                <input
                  type="checkbox"
                  aria-label={`Select ${it.name}`}
                  checked={selectedIds.has(it.id)}
                  onChange={() => toggleSelected(it.id)}
                  style={{ width: 17, height: 17, margin: "2px 0 0", accentColor: "var(--accent)", cursor: "pointer" }}
                />
              ) : it.kind === "contextual" && it.status === "queued" ? (
                // Not a checkbox that happens to be missing — an information
                // mark, so the empty slot where every other row has a control
                // reads as deliberate rather than as a row that failed to
                // render one.
                <span
                  role="img"
                  aria-label="context"
                  title="Context, not a selectable gap"
                  style={{
                    width: 17,
                    height: 17,
                    borderRadius: 5,
                    marginTop: 2,
                    flex: "none",
                    background: "var(--surface-2, rgba(127,127,127,0.08))",
                    border: "1px solid var(--border)",
                    display: "grid",
                    placeItems: "center",
                    color: "var(--muted)",
                    fontSize: 9,
                    fontWeight: FW.extrabold,
                    fontStyle: "italic",
                  }}
                >
                  i
                </span>
              ) : (
                <StatusDot status={it.status} working={working} />
              )}
              <span style={{ minWidth: 0 }}>
                {/* Title and the reason toggle share a line. Seven items fit on
                    screen at a row height of one line; at two they do not, and
                    the queue stops being scannable — which was the whole
                    argument for having one queue. */}
                <span style={{ display: "flex", alignItems: "baseline", gap: 9, minWidth: 0 }}>
                  {/* One line, always. A responsibility lifted verbatim out of
                      a JD runs to 150+ characters and used to wrap to three
                      lines, so four rows filled the rail and the queue stopped
                      being scannable — which was the entire argument for having
                      one queue. The full text stays reachable: `title` on hover
                      and the toggle below. */}
                  <span
                    className="tq-title"
                    title={isLongTitle(it.name) ? it.name : undefined}
                    style={{
                      fontSize: FS.body,
                      fontWeight: FW.semibold,
                      minWidth: 0,
                      flex: "1 1 auto",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                      // Plain ink. Severity is the stripe now, and colouring the
                      // title too made every row shout at the same volume.
                      color:
                        it.status === "not_coverable" || it.status === "ignored"
                          ? "var(--muted)"
                          : "var(--text)",
                    }}
                  >
                    {it.name}
                  </span>
                </span>
                {/* The verdict and the reason toggle share the second line.
                 *
                 * A row used to be one line, which kept seven on screen. The
                 * cost was that the row said WHAT the requirement is and never
                 * what we are claiming about it, so "Kubernetes" and "Master's
                 * degree in CS" read as the same kind of problem when one is a
                 * word to add and the other is a credential you either hold or
                 * do not. The verdict is that missing sentence, in two or three
                 * words. Height stays predictable because the title above is
                 * still clipped to one line — that clip is what stopped a
                 * 150-character JD responsibility from filling the rail, and it
                 * is untouched. */}
                {(verdict || it.detail || it.nature) ? (
                  <span style={{ display: "flex", alignItems: "baseline", gap: 9, marginTop: 2, minWidth: 0 }}>
                    {/* Nature before verdict: what the ask IS, then what we
                        claim about it — "Language · Scanner didn't find it"
                        reads in that order. */}
                    {it.nature ? (
                      <span style={NATURE_CHIP_STYLE} data-nature-chip>
                        {it.nature}
                      </span>
                    ) : null}
                    {/* A measurement about the posting, between the label and
                        the claim: "Language · ×4 in posting · Partial match".
                        No threshold here: the producer stamps `freq` only at
                        EMPHASIS_MIN or above, and a second copy of that bar
                        would drift (the two-hand-maintained-copies trap). */}
                    {typeof it.freq === "number" ? (
                      <span style={FREQ_CHIP_STYLE} data-freq-chip>
                        ×{it.freq} in posting
                      </span>
                    ) : null}
                    {verdict ? (
                      <span style={verdictChipStyle(verdict)}>
                        {VERDICT_LABEL[verdict]}
                      </span>
                    ) : null}
                    {/* Only where a target resolves, and never on a receipt —
                        applied rows carry their own See-it action. */}
                    {onSeeInResume && it.status !== "applied" && canSeeInResume?.(it) ? (
                      <button
                        type="button"
                        data-see-in-resume
                        onClick={() => onSeeInResume(it)}
                        style={{ border: 0, background: "none", color: "var(--accent-ink, var(--accent))", padding: 0, fontSize: FS.caption, fontWeight: FW.semibold, cursor: "pointer", whiteSpace: "nowrap", flex: "none" }}
                      >
                        See it in your résumé →
                      </button>
                    ) : null}
                    {it.detail ? (
                      <button
                        type="button"
                        aria-expanded={detailOpen}
                        onClick={() => toggleDetail(it.id)}
                        style={{ border: 0, background: "none", color: "var(--muted)", padding: 0, fontSize: FS.caption, cursor: "pointer", textDecoration: "underline", textUnderlineOffset: 3, whiteSpace: "nowrap", flex: "none" }}
                      >
                        {/* A cut-off title makes this "show me the rest"; an
                            intact one makes it "explain". Same control, and the
                            label should not claim the wrong one. */}
                        {detailOpen
                        ? "Hide"
                        : it.status === "applied" && appliedChangeFor
                          // A receipt's expansion shows the edit itself, and
                          // the label should promise exactly that — "Why this
                          // matters" on finished work reads like a nag.
                          ? "What changed"
                          : it.status === "covered"
                          // On a covered row the detail IS the evidence, and
                          // "Why this matters" would promise an explanation of
                          // a problem the user does not have.
                          ? "Show the evidence"
                          : isLongTitle(it.name) ? "More" : "Why this matters"}
                      </button>
                    ) : null}
                  </span>
                ) : null}
                {/* Expanding a clipped row has to give back the words the clip
                    took, or "More" leads somewhere that does not contain what
                    was hidden. */}
                {detailOpen && isLongTitle(it.name) ? (
                  <span style={{ display: "block", fontSize: FS.small, color: "var(--text)", marginTop: 5, maxWidth: "52ch", lineHeight: 1.45 }}>
                    {it.name}
                  </span>
                ) : null}
                {detailOpen && it.status === "applied" && appliedChangeFor ? (
                  // The receipt says WHAT changed, not just that something did.
                  // Field-asked: "More should give more detail on what we
                  // applied and changed". The change is derived from the same
                  // override map the preview renders, so this can never
                  // disagree with the document.
                  (() => {
                    const change = appliedChangeFor(it.name);
                    if (!change) {
                      const undo = undoFor?.(it.name) ?? null;
                      return (
                        <span style={{ display: "block", fontSize: FS.small, color: "var(--muted)", marginTop: 4, maxWidth: "52ch", lineHeight: 1.45 }}>
                          A later fix rewrote the same line, so this one&rsquo;s exact text
                          is no longer separately visible. The requirement stays counted;
                          run Fix again if you want its wording back.
                          {undo ? <RowUndo onUndo={undo} /> : null}
                        </span>
                      );
                    }
                    const undo = undoFor?.(it.name) ?? null;
                    return (
                      <span style={{ display: "block", fontSize: FS.small, marginTop: 5, maxWidth: "56ch", lineHeight: 1.5 }}>
                        {change.before ? (
                          <span style={{ display: "block", color: "var(--muted)" }}>
                            <b style={{ fontWeight: FW.bold }}>Was:</b> {change.before}
                          </span>
                        ) : null}
                        <span style={{ display: "block", color: "var(--text)", marginTop: 3 }}>
                          <b style={{ fontWeight: FW.bold }}>Now:</b> <AppliedChangeText change={change} />
                        </span>
                        {undo ? <RowUndo onUndo={undo} /> : null}
                      </span>
                    );
                  })()
                ) : it.detail && detailOpen ? (
                  <span style={{ display: "block", fontSize: FS.small, color: "var(--muted)", marginTop: 4, maxWidth: "52ch", lineHeight: 1.45 }}>
                    {it.detail}
                  </span>
                ) : null}
              </span>
              {action === "no_action" || action === "no_fabrication" ? (
                // Deliberately not a button. There is nothing to press, and a
                // bordered control that does nothing when clicked is worse
                // than plain text saying so.
                <span style={{ fontSize: FS.small, color: "var(--muted)", whiteSpace: "nowrap" }}>
                  {ACTION_LABEL[action]}
                </span>
              ) : action === "view_change" && appliedChangeFor && appliedChangeFor(it.name) === null ? (
                // A "See it" that silently does nothing is worse than none:
                // the change this receipt records was folded into a line a
                // later fix rewrote, so there is no frame to scroll to. The
                // expanded detail explains; the right slot stays quiet.
                <span />
              ) : action && onItemAction ? (
                <button
                  type="button"
                  onClick={() => onItemAction(it, action)}
                  style={ROW_ACTION_STYLE}
                >
                  {actionLabel(action, it)}
                </button>
              ) : (
                <span />
              )}
            </div>
            {expanded && renderExpansion ? <div className="tq-expand">{renderExpansion(it)}</div> : null}
            </li>
          );
        })}
            </ul>
          </li>
        ))}
      </ul>

      {hiddenCount > 0 ? (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          style={{ width: "100%", border: 0, borderTop: "1px solid var(--border)", background: "var(--surface-2, rgba(127,127,127,0.06))", padding: "10px 14px", color: "var(--accent-ink, #0559c7)", fontSize: FS.small, fontWeight: FW.semibold, cursor: "pointer" }}
        >
          {/* Names the bands, not a bare count. What is behind this is context
              and reassurance, never a blocker, and saying so is the difference
              between a control you can skip and one you have to open to know. */}
          Show {hiddenCount} more from {joinBandNames(hiddenBandNames)}
        </button>
      ) : showAll && collapsibleTotal > 0 ? (
        <button
          type="button"
          onClick={() => setShowAll(false)}
          style={{ width: "100%", border: 0, borderTop: "1px solid var(--border)", background: "var(--surface-2, rgba(127,127,127,0.06))", padding: "10px 14px", color: "var(--accent-ink, #0559c7)", fontSize: FS.small, fontWeight: FW.semibold, cursor: "pointer" }}
        >
          Collapse the advisory rows
        </button>
      ) : null}

      {finished ? (
        <div style={{ borderTop: "1px solid var(--border)", padding: "13px 14px", background: "var(--green-bg, rgba(5,150,105,0.12))" }}>
          <div style={{ fontSize: FS.body, fontWeight: FW.bold, color: "var(--green-ink, #16a34a)" }}>
            All done
          </div>
          <p style={{ margin: "3px 0 10px", fontSize: FS.small, color: "var(--text)" }}>
            {c.applied} added · {c.needsReview} waiting on your check · {c.notCoverable + c.ignored} left
            out, each with the reason next to it.
          </p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {onDownload ? (
              <button
                type="button"
                onClick={onDownload}
                style={{
                  background: "var(--green-ink, #16a34a)",
                  color: "var(--on-fill, #fff)",
                  border: 0,
                  borderRadius: 8,
                  fontSize: FS.body,
                  fontWeight: FW.bold,
                  padding: "8px 14px",
                  cursor: "pointer",
                }}
              >
                Download PDF
              </button>
            ) : null}
            {onInterviewPrep ? (
              <button
                type="button"
                onClick={onInterviewPrep}
                style={{
                  background: "var(--accent)",
                  color: "var(--on-fill, #fff)",
                  border: 0,
                  borderRadius: 8,
                  fontSize: FS.body,
                  fontWeight: FW.bold,
                  padding: "8px 14px",
                  cursor: "pointer",
                }}
              >
                Prep for the interview
              </button>
            ) : null}
          </div>
          {onInterviewPrep ? (
            <p style={{ margin: "7px 0 0", fontSize: FS.caption, color: "var(--muted)" }}>
              Your tailored résumé and this job carry over.
            </p>
          ) : null}
        </div>
      ) : null}

      <style>{`
        .rn-queue-spin { animation: rnQueueSpin .7s linear infinite; }
        @keyframes rnQueueSpin { to { transform: rotate(360deg); } }
        @media (prefers-reduced-motion: reduce) { .rn-queue-spin { animation: none; } }
      `}</style>
    </div>
  );
}
