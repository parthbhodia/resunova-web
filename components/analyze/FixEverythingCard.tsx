// The way to a full score, at the top of the Improvement Plan.
//
// Two jobs, in the order a person does them:
//
//   1. "Fix all N lines". Every line that fails a counted check gets a rewrite
//      the same checks pass (lib/lineFixes.ts). Before this card a scan offered
//      a rewrite for about 5 of the 13 bullets an average résumé has, so a
//      person who applied everything still ended near 77.
//   2. "N numbers to fill in". A rewrite leaves a blank such as [X%] where the
//      original had no figure. A blank counts half until it holds the person's
//      real number, so each one is listed here with a box to type it into.
//
// A line no rewrite passed for is shown by its own words with what it still
// needs, and is not offered to the button again: the click that just failed on
// it is not a way to fix it.
//
// On a narrow screen the plan's column is not shown, so the same two parts are
// placed separately: `FixLinesBar` under the score bar, `FixResults` below it.
//
// The card owns nothing but what is being typed. Counts come from the score
// (they are counted from the text, like the score), and every sentence about
// what happened is built from what actually happened.

import React, { useState } from "react";
import {
  firstBlank,
  fixButtonLabel,
  fixOutcomeLine,
  isUsableNumber,
  type BlankLine,
  type RefusedLine,
} from "@/lib/lineFixes";

export type FixRunState =
  | { status: "idle" }
  | { status: "working" }
  | { status: "done"; fixed: number; refused: RefusedLine[] }
  | { status: "error"; message: string };

interface FixEverythingCardProps {
  /** Lines a rewrite can still fix, from the score. Null when the API did not say. */
  linesToFix: number | null;
  run: FixRunState;
  onFix: () => void;
  /** Applied lines that still hold a blank. */
  blanks: BlankLine[];
  /** Put this number into the line's first blank. */
  onFill: (index: number, value: string) => void;
  /** Bring the line into view in the résumé. */
  onShow: (index: number) => void;
}

/** Width of a blank's box, in characters: room for the hint or a number such as 1,200. */
export function blankBoxWidthCh(inner: string): number {
  return Math.min(14, Math.max(6, inner.length + 2));
}

/** Blanks listed at once; the rest are counted. */
export const BLANKS_SHOWN = 5;
/** Refused lines listed at once; the rest are counted. */
export const REFUSED_SHOWN = 3;

const eyebrow: React.CSSProperties = {
  fontSize: 10,
  fontWeight: 700,
  color: "var(--dim)",
  textTransform: "uppercase",
  letterSpacing: 0.6,
  marginBottom: 6,
};

const body: React.CSSProperties = { fontSize: 11, color: "var(--muted)", lineHeight: 1.45 };

/** A phone zooms the whole page when a field under 16px takes focus. */
export const TOUCH_FIELD_FONT_PX = 16;

function BlankRow({ row, onFill, onShow, touch }: { row: BlankLine; onFill: FixEverythingCardProps["onFill"]; onShow: FixEverythingCardProps["onShow"]; touch: boolean }) {
  const [typed, setTyped] = useState("");
  const blank = firstBlank(row.text);
  if (!blank) return null;
  const usable = isUsableNumber(typed);
  const commit = () => {
    if (!usable) return;
    onFill(row.index, typed);
    setTyped("");
  };
  return (
    <li data-testid="blank-row" style={{ listStyle: "none", padding: "8px 0", borderTop: "1px solid var(--border)" }}>
      <div style={{ fontSize: 12, color: "var(--text)", lineHeight: 1.5 }}>
        {blank.before}
        <input
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            }
          }}
          onBlur={commit}
          inputMode="decimal"
          placeholder={blank.inner}
          aria-label={`Your number for: ${blank.before.trim().slice(-60)} ${blank.blank}`}
          style={{
            // The app's base rule makes every input a full-width block. This
            // one stands inside a sentence, where the blank was.
            display: "inline-block",
            width: `${blankBoxWidthCh(blank.inner)}ch`,
            boxSizing: "content-box",
            verticalAlign: "baseline",
            fontFamily: "inherit",
            fontSize: touch ? TOUCH_FIELD_FONT_PX : 12,
            lineHeight: 1.3,
            padding: "2px 6px",
            margin: "0 2px",
            borderRadius: 6,
            border: "1px solid var(--accent)",
            background: "var(--surface)",
            color: "var(--text)",
            maxWidth: "calc(100% - 18px)",
          }}
        />
        {blank.after}
      </div>
      <button
        type="button"
        onClick={() => onShow(row.index)}
        style={{
          marginTop: 4,
          padding: 0,
          border: "none",
          background: "none",
          color: "var(--accent-ink, var(--accent))",
          fontSize: 11,
          fontWeight: 600,
          cursor: "pointer",
          fontFamily: "inherit",
        }}
      >
        Show in résumé
      </button>
    </li>
  );
}

/** Lines the button can still help: not the ones its last run failed on. */
export function fixableLines(linesToFix: number | null, run: FixRunState): number {
  const refused = run.status === "done" ? run.refused.length : 0;
  return Math.max(0, (linesToFix ?? 0) - refused);
}

function losingPoints(lines: number): string {
  return lines === 1 ? "1 line still loses points" : `${lines} lines still lose points`;
}

function FixButton({ fixable, working, onFix, minHeight }: { fixable: number; working: boolean; onFix: () => void; minHeight: number }) {
  return (
    <button
      type="button"
      onClick={onFix}
      disabled={working}
      data-testid="fix-all-lines"
      style={{
        width: "100%",
        minHeight,
        padding: "9px 12px",
        borderRadius: 8,
        border: "none",
        background: "var(--accent)",
        color: "var(--on-fill)",
        fontSize: 13,
        fontWeight: 700,
        cursor: working ? "default" : "pointer",
        opacity: working ? 0.7 : 1,
        fontFamily: "inherit",
      }}
    >
      {working ? "Rewriting…" : fixButtonLabel(fixable)}
    </button>
  );
}

/** Whether there is anything to show under the button: a finished run, an error, or blanks to fill. */
export function hasFixResults(run: FixRunState, blanks: BlankLine[]): boolean {
  return blanks.length > 0 || run.status === "error" || run.status === "done";
}

interface FixResultsProps {
  run: FixRunState;
  blanks: BlankLine[];
  onFill: FixEverythingCardProps["onFill"];
  onShow: FixEverythingCardProps["onShow"];
  /** On a touch screen: fields large enough that focusing one does not zoom the page. */
  touch?: boolean;
}

/**
 * What the last run did and what is left for the person: the lines it wrote,
 * the lines it could not, and a box for each number still to fill in.
 */
export function FixResults({ run, blanks, onFill, onShow, touch = false }: FixResultsProps) {
  if (!hasFixResults(run, blanks)) return null;
  const refused = run.status === "done" ? run.refused : [];
  const outcome = run.status === "done" ? fixOutcomeLine(run.fixed, refused.length) : "";
  const shown = blanks.slice(0, BLANKS_SHOWN);
  const more = blanks.length - shown.length;
  const refusedShown = refused.slice(0, REFUSED_SHOWN);
  const refusedMore = refused.length - refusedShown.length;

  return (
    <div data-testid="fix-results" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {outcome ? (
        <div role="status" data-testid="fix-outcome" style={{ ...body, color: "var(--text)" }}>
          {outcome}
        </div>
      ) : null}
      {refused.length > 0 ? (
        <div data-testid="fix-refused">
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text)", lineHeight: 1.4 }}>
            {refused.length === 1 ? "1 line needs your own edit" : `${refused.length} lines need your own edit`}
          </div>
          <ul style={{ margin: "4px 0 0", padding: 0 }}>
            {refusedShown.map((row) => (
              <li key={row.text} data-testid="refused-row" style={{ listStyle: "none", padding: "6px 0", borderTop: "1px solid var(--border)" }}>
                <div
                  title={row.text}
                  style={{
                    fontSize: 12,
                    color: "var(--text)",
                    lineHeight: 1.45,
                    display: "-webkit-box",
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: "vertical",
                    overflow: "hidden",
                  }}
                >
                  {row.text}
                </div>
                {row.needs ? <div style={{ ...body, marginTop: 2 }}>{row.needs}</div> : null}
              </li>
            ))}
          </ul>
          {refusedMore > 0 ? (
            <div style={{ ...body, marginTop: 4 }}>
              {refusedMore === 1 ? "And 1 more." : `And ${refusedMore} more.`}
            </div>
          ) : null}
        </div>
      ) : null}
      {run.status === "error" ? (
        <div role="alert" data-testid="fix-error" style={{ ...body, color: "var(--red-ink, var(--red))" }}>
          {run.message}
        </div>
      ) : null}

      {blanks.length > 0 ? (
        <div>
          <div style={eyebrow}>Your numbers</div>
          <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text)", lineHeight: 1.35, marginBottom: 4 }}>
            {blanks.length === 1 ? "1 number to fill in" : `${blanks.length} numbers to fill in`}
          </div>
          <div style={{ ...body, marginBottom: 6 }}>
            Each blank counts half until it holds your real number. Type it and press Enter.
          </div>
          <ul style={{ margin: 0, padding: 0 }}>
            {shown.map((row) => (
              <BlankRow key={`${row.index}:${row.text}`} row={row} onFill={onFill} onShow={onShow} touch={touch} />
            ))}
          </ul>
          {more > 0 ? (
            <div style={{ ...body, marginTop: 6 }}>
              {more === 1 ? "And 1 more after these." : `And ${more} more after these.`}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/**
 * The button alone, for a narrow screen, where the plan's column is not shown.
 * It sits under the score bar; what the run did is shown by `FixResults` below it.
 */
export function FixLinesBar({ linesToFix, run, onFix }: Pick<FixEverythingCardProps, "linesToFix" | "run" | "onFix">) {
  const working = run.status === "working";
  const fixable = fixableLines(linesToFix, run);
  if (fixable <= 0 && !working) return null;
  return (
    <div data-testid="fix-lines-bar">
      <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text)", lineHeight: 1.35, marginBottom: 6 }}>
        {losingPoints(linesToFix ?? 0)}
      </div>
      <FixButton fixable={fixable} working={working} onFix={onFix} minHeight={44} />
    </div>
  );
}

export default function FixEverythingCard({ linesToFix, run, onFix, blanks, onFill, onShow }: FixEverythingCardProps) {
  const working = run.status === "working";
  const fixable = fixableLines(linesToFix, run);
  const showFix = fixable > 0 || working;
  if (!showFix && !hasFixResults(run, blanks)) return null;

  return (
    <div
      data-testid="fix-everything"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 12,
        marginBottom: 12,
        paddingBottom: 12,
        borderBottom: "1px solid var(--border)",
      }}
    >
      {showFix ? (
        <div>
          <div style={eyebrow}>Raise your score</div>
          <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text)", lineHeight: 1.35, marginBottom: 4 }}>
            {losingPoints(linesToFix ?? 0)}
          </div>
          <div style={{ ...body, marginBottom: 10 }}>
            One click rewrites them. A rewrite is kept only if it passes the checks behind your score.
          </div>
          <FixButton fixable={fixable} working={working} onFix={onFix} minHeight={40} />
        </div>
      ) : null}
      <FixResults run={run} blanks={blanks} onFill={onFill} onShow={onShow} />
    </div>
  );
}
