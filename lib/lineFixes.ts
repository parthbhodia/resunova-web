/**
 * A checked rewrite for every line that loses points.
 *
 * A scan writes a rewrite for the few bullets its model picks. Measured on 114
 * real résumés, that left most lines that lose points with no fix: a person
 * who applied everything on offer went from 70 to 77 on average, and 34 of the
 * 114 gained nothing. `POST /api/analyze-fix-lines` returns a rewrite for every
 * failing line and keeps only rewrites the score's own rules pass.
 *
 * This module is the web's half: ask for the fixes, decide which line of the
 * résumé each one belongs to, and put in front of the person every number
 * that is not theirs yet.
 *
 * A line with no figure gets one written in by the model (founder, 2026-11-30:
 * "the model writing a plausible figure ... with numbers the person must
 * check"). The API names those figures on each fix (`estimated`), and this
 * module keeps them with the line so the card can list each one in a box the
 * person can correct. A blank such as "[X%]" (what the API writes when it is
 * not asked for an estimate) is handled the same way: listed, with a box.
 *
 * RULES:
 *  - The request asks for estimates ONLY because this code lists them. A
 *    caller that cannot show `estimated` must not send `numbers: "estimate"`.
 *  - A response that does not parse is a failure, never "nothing to fix".
 *  - A fix lands on the line it was written for. A line the screen already
 *    knows (a flagged bullet, or one showing an applied edit) keeps its place;
 *    only a line the scan never listed is added to the list.
 */
import { apiFetch, refusalFrom } from "@/lib/apiClient";
import { normalizeForMatch } from "@/lib/resumeBulletMatch";

export interface LineFix {
  /** The line as it stands in the text that was sent, without its bullet mark. */
  original: string;
  improved: string;
  /** Ids of the checks the original failed. */
  checks: string[];
  category: string;
  issueCategories: string[];
  /** Figures the rewrite holds that the original did not: the model's, not the person's. */
  estimated: string[];
}

export interface SummaryFix {
  original: string;
  improved: string;
  checks: string[];
}

export interface UnfixedLine {
  original: string;
  checks: string[];
  reason: string;
  kind?: string;
}

export interface LineFixResult {
  fixes: LineFix[];
  summary: SummaryFix | null;
  unfixed: UnfixedLine[];
  /** Failing lines past the per-request limit; a second request reaches them. */
  notAttempted: number;
}

export type LineFixFailure = "sign_in" | "rate_limited" | "not_counted" | "unavailable";

export class LineFixError extends Error {
  kind: LineFixFailure;
  constructor(kind: LineFixFailure) {
    super(`analyze-fix-lines: ${kind}`);
    this.kind = kind;
  }
}

/** Lines the API rewrites in one request (`MAX_LINES` in the API). */
export const MAX_LINES_PER_REQUEST = 30;

/**
 * How a line with no number is written: "estimate" (the model writes a
 * plausible figure, listed for the person to check) or "placeholder" (a blank
 * to fill in). One switch; the card's wording follows it.
 */
export const FIX_NUMBERS: "estimate" | "placeholder" = "estimate";

/** Figures listed for one line at most, and how long one may be. */
const MAX_FIGURES_PER_LINE = 8;
const MAX_FIGURE_CHARS = 24;

function figures(raw: unknown): string[] {
  const out: string[] = [];
  for (const item of strings(raw)) {
    const figure = item.trim();
    if (!figure || figure.length > MAX_FIGURE_CHARS || /\s/.test(figure) || out.includes(figure)) continue;
    out.push(figure);
    if (out.length >= MAX_FIGURES_PER_LINE) break;
  }
  return out;
}

function strings(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : [];
}

function parseFix(raw: unknown): LineFix | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.original !== "string" || typeof r.improved !== "string") return null;
  const original = r.original.trim();
  const improved = r.improved.trim();
  if (!original || !improved) return null;
  const issueCategories = strings(r.issueCategories);
  const category = typeof r.category === "string" && r.category ? r.category : issueCategories[0] ?? "";
  if (!category) return null;
  return {
    original,
    improved,
    checks: strings(r.checks),
    category,
    issueCategories: issueCategories.length > 0 ? issueCategories : [category],
    // Only a figure the rewrite really holds can be put in a box.
    estimated: figures(r.estimated).filter((figure) => findFigure(improved, figure) !== null),
  };
}

/** The response as a result, or null when it is not one. */
export function parseLineFixes(raw: unknown): LineFixResult | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.fixes)) return null;
  const fixes = r.fixes.map(parseFix).filter((f): f is LineFix => f !== null);
  let summary: SummaryFix | null = null;
  if (r.summary && typeof r.summary === "object") {
    const s = r.summary as Record<string, unknown>;
    if (typeof s.original === "string" && typeof s.improved === "string" && s.original.trim() && s.improved.trim()) {
      summary = { original: s.original.trim(), improved: s.improved.trim(), checks: strings(s.checks) };
    }
  }
  const unfixed: UnfixedLine[] = [];
  for (const row of Array.isArray(r.unfixed) ? r.unfixed : []) {
    if (!row || typeof row !== "object") continue;
    const u = row as Record<string, unknown>;
    if (typeof u.original !== "string" || !u.original.trim()) continue;
    unfixed.push({
      original: u.original.trim(),
      checks: strings(u.checks),
      reason: typeof u.reason === "string" ? u.reason : "",
      ...(typeof u.kind === "string" ? { kind: u.kind } : {}),
    });
  }
  const notAttempted = typeof r.notAttempted === "number" && Number.isFinite(r.notAttempted) ? Math.max(0, r.notAttempted) : 0;
  return { fixes, summary, unfixed, notAttempted };
}

/**
 * `POST /api/analyze-fix-lines` for this text. Throws `LineFixError` naming
 * what went wrong, so the caller can say it: needing an account, too many
 * requests, a résumé the checks cannot read, or the service not answering.
 */
export async function fetchLineFixes(text: string, signal?: AbortSignal): Promise<LineFixResult> {
  let res: Response;
  try {
    res = await apiFetch("/api/analyze-fix-lines", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resume_text: text, numbers: FIX_NUMBERS }),
      signal,
    });
  } catch {
    throw new LineFixError("unavailable");
  }
  if (res.status === 422) throw new LineFixError("not_counted");
  if (res.status === 401 || res.status === 429) {
    let body: unknown = null;
    try { body = await res.json(); } catch { /* no body */ }
    const refusal = refusalFrom(res.status, body);
    throw new LineFixError(res.status === 401 || refusal?.remedy === "sign_in" ? "sign_in" : "rate_limited");
  }
  if (!res.ok) throw new LineFixError("unavailable");
  let parsed: LineFixResult | null = null;
  try { parsed = parseLineFixes(await res.json()); } catch { parsed = null; }
  if (!parsed) throw new LineFixError("unavailable");
  return parsed;
}

/** What the person is told when the fixes could not be fetched. */
export function lineFixFailureMessage(kind: LineFixFailure): string {
  switch (kind) {
    case "sign_in":
      return "Sign in to have these lines rewritten.";
    case "rate_limited":
      return "That is a lot of rewrites in a few minutes. Try again shortly.";
    case "not_counted":
      return "These rewrites work on résumés written in English.";
    default:
      return "We couldn't write the fixes just now. Try again.";
  }
}

/** What each failed check is called on a bullet's card. */
export const CHECK_ISSUE_LABEL: Record<string, string> = {
  metrics: "No measurable result",
  action_leads: "Does not open with an action",
  duty_phrases: "Duty phrase",
  active_voice: "Passive voice",
  pronouns: "Personal pronoun",
  filler: "Filler phrase",
  bullet_length: "Bullet length",
  verb_variety: "Repeated opening verb",
};

/** A bullet the scan did not list, added so its fix has somewhere to live. */
export interface AddedBullet {
  originalBullet: string;
  improvedBullet: string;
  score: number;
  issues: string[];
  primaryCategory: string;
  issueCategories: string[];
  categoryRewrites: Record<string, string>;
}

/** Score given to an added bullet: it failed a counted check, so it reads as weak until fixed. */
export const ADDED_BULLET_SCORE = 50;

export interface LineFixPlan {
  /** The text each bullet shows once the fixes are applied, by bullet index. */
  overrides: Record<number, string>;
  /** Bullets to append to the list; their indices continue from its end, in order. */
  added: AddedBullet[];
  /** The figures the model wrote into each applied line, by bullet index. Lines with none are absent. */
  estimated: Record<number, string[]>;
}

/**
 * Where each fix lands.
 *
 * The text that was sent is the résumé as it stands, edits included. So a
 * fix's `original` is one of three things, tried in this order:
 *   1. the text an applied edit is showing (the fix replaces that edit);
 *   2. a bullet the scan listed (the fix is applied to it);
 *   3. a line the scan never listed (it is added to the list, with its fix).
 */
export function planLineFixes(opts: {
  analysisBullets: Array<{ originalBullet?: string }>;
  lineOverrides: Record<number, string>;
  fixes: LineFix[];
}): LineFixPlan {
  const { analysisBullets, lineOverrides, fixes } = opts;
  const byShown = new Map<string, number>();
  for (const [key, text] of Object.entries(lineOverrides)) {
    const norm = normalizeForMatch(text ?? "");
    if (norm && !byShown.has(norm)) byShown.set(norm, Number(key));
  }
  const byOriginal = new Map<string, number>();
  analysisBullets.forEach((bullet, index) => {
    // A bullet showing an applied edit is found by what it shows, not by what it was.
    if (index in lineOverrides) return;
    const norm = normalizeForMatch(bullet.originalBullet ?? "");
    if (norm && !byOriginal.has(norm)) byOriginal.set(norm, index);
  });

  const overrides: Record<number, string> = {};
  const estimated: Record<number, string[]> = {};
  const added: AddedBullet[] = [];
  const addedAt = new Map<string, number>();
  for (const fix of fixes) {
    const norm = normalizeForMatch(fix.original);
    if (!norm || normalizeForMatch(fix.improved) === norm) continue;
    let index = byShown.get(norm) ?? byOriginal.get(norm) ?? addedAt.get(norm);
    if (index === undefined) {
      index = analysisBullets.length + added.length;
      addedAt.set(norm, index);
      added.push({
        originalBullet: fix.original,
        improvedBullet: fix.improved,
        score: ADDED_BULLET_SCORE,
        issues: fix.checks.map((c) => CHECK_ISSUE_LABEL[c]).filter((label): label is string => !!label),
        primaryCategory: fix.category,
        issueCategories: fix.issueCategories,
        categoryRewrites: Object.fromEntries(fix.issueCategories.map((c) => [c, fix.improved])),
      });
    }
    overrides[index] = fix.improved;
    if (fix.estimated.length > 0) estimated[index] = fix.estimated;
    else delete estimated[index];
  }
  return { overrides, added, estimated };
}

// ── Numbers the model wrote ───────────────────────────────────────────────────

// What may stand around a figure without being part of it. The API reads a
// line the same way (`measured_figures`), so "(300 clinics)," holds "300".
const EDGE_PUNCTUATION = "()[],;:.!?\"'";

function stripEdges(chunk: string): { core: string; lead: number } {
  let start = 0;
  let end = chunk.length;
  while (start < end && EDGE_PUNCTUATION.includes(chunk[start])) start += 1;
  while (end > start && EDGE_PUNCTUATION.includes(chunk[end - 1])) end -= 1;
  return { core: chunk.slice(start, end), lead: start };
}

/**
 * Where `figure` stands in `text` as a whole word of its own, or null.
 * "12" is found in "for 12 managers" and in "(12)", never inside "120" or "v12".
 */
export function findFigure(text: string, figure: string): { start: number; end: number } | null {
  if (!figure) return null;
  const chunks = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = chunks.exec(text)) !== null) {
    const { core, lead } = stripEdges(m[0]);
    if (core === figure) {
      const start = m.index + lead;
      return { start, end: start + figure.length };
    }
  }
  return null;
}

/** A line showing figures the model wrote, as the card lists it. */
export interface CheckLine {
  index: number;
  text: string;
  /** The figures still in the line, in the order they stand in it. */
  figures: string[];
}

/**
 * The applied lines that still hold a figure the model wrote, in bullet order.
 *
 * A figure is listed only while it is still in the line as written: one the
 * person has replaced, or a line they have reverted or rewritten, leaves the
 * list without any bookkeeping.
 */
export function linesToCheck(
  lineOverrides: Record<number, string>,
  estimated: Record<number, string[]>,
): CheckLine[] {
  const out: CheckLine[] = [];
  for (const [key, listed] of Object.entries(estimated)) {
    const index = Number(key);
    const text = lineOverrides[index];
    if (!Number.isFinite(index) || typeof text !== "string" || !Array.isArray(listed)) continue;
    const found = listed
      .map((figure) => ({ figure, at: findFigure(text, figure) }))
      .filter((row): row is { figure: string; at: { start: number; end: number } } => row.at !== null)
      .sort((a, b) => a.at.start - b.at.start)
      .map((row) => row.figure);
    if (found.length > 0) out.push({ index, text, figures: found });
  }
  return out.sort((a, b) => a.index - b.index);
}

/** How many figures those lines hold between them. */
export function figuresToCheck(lines: CheckLine[]): number {
  return lines.reduce((sum, line) => sum + line.figures.length, 0);
}

/** A line cut at its listed figures: text, figure, text, figure, text. */
export function splitAtFigures(text: string, listed: string[]): Array<{ text: string } | { figure: string }> {
  const marks = listed
    .map((figure) => ({ figure, at: findFigure(text, figure) }))
    .filter((row): row is { figure: string; at: { start: number; end: number } } => row.at !== null)
    .sort((a, b) => a.at.start - b.at.start);
  const parts: Array<{ text: string } | { figure: string }> = [];
  let cursor = 0;
  for (const mark of marks) {
    if (mark.at.start < cursor) continue;
    if (mark.at.start > cursor) parts.push({ text: text.slice(cursor, mark.at.start) });
    parts.push({ figure: mark.figure });
    cursor = mark.at.end;
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor) });
  return parts;
}

/**
 * Whether what was typed can take a figure's place. A number takes a number's
 * place. Where the model wrote a word ("doubled"), any word can.
 */
export function isUsableCorrection(figure: string, value: string): boolean {
  const typed = value.trim();
  if (!typed || /\s{2,}/.test(typed) || typed.length > 40) return false;
  return /\d/.test(figure) ? /\d/.test(typed) : true;
}

/** The line with the person's own figure where the model's stood. */
export function replaceFigure(text: string, figure: string, value: string): string {
  const at = findFigure(text, figure);
  const typed = value.trim();
  if (!at || !isUsableCorrection(figure, typed)) return text;
  return `${text.slice(0, at.start)}${typed}${text.slice(at.end)}`;
}

/** "3 numbers to check". */
export function checkHeading(count: number): string {
  return count === 1 ? "1 number to check" : `${count} numbers to check`;
}

/** What the card says under its heading, before the click. */
export function fixCardIntro(mode: "estimate" | "placeholder" = FIX_NUMBERS): string {
  return mode === "estimate"
    ? "One click rewrites them. Where a line has no number, we write in an estimate and list it for you to check."
    : "One click rewrites them. A rewrite is kept only if it passes the checks behind your score.";
}

// ── Blanks left for the person ────────────────────────────────────────────────

const BLANK_RE = /\[([^\]\n]{1,24})\]/;
// The stand-in letter inside a blank: the X of [X%], the N of [N hours].
const STAND_IN_RE = /(^|[^A-Za-z])[XYNZ](?![A-Za-z])/;

/** The first blank in a line, or null. */
export function firstBlank(text: string): { before: string; blank: string; inner: string; after: string } | null {
  const m = BLANK_RE.exec(text);
  if (!m) return null;
  return {
    before: text.slice(0, m.index),
    blank: m[0],
    inner: m[1].trim(),
    after: text.slice(m.index + m[0].length),
  };
}

/** Whether what was typed can stand in a blank: it has to hold a figure. */
export function isUsableNumber(value: string): boolean {
  return /\d/.test(value);
}

/**
 * The line with its first blank filled.
 *
 * The blank keeps its own unit: "30" typed into "[X%]" gives "30%", "6" into
 * "[N hours]" gives "6 hours", "12,000" into "[$Y]" gives "$12,000". A unit
 * the person typed as well is not doubled.
 */
export function fillBlank(text: string, value: string): string {
  const found = firstBlank(text);
  const typed = value.trim();
  if (!found || !isUsableNumber(typed)) return text;
  let filled = STAND_IN_RE.test(found.inner)
    ? found.inner.replace(STAND_IN_RE, (_m, lead: string) => `${lead}${typed}`)
    : typed;
  filled = filled.replace(/%\s*%/g, "%").replace(/\$\s*\$/g, "$").replace(/~\s*~/g, "~");
  return `${found.before}${filled}${found.after}`;
}

export interface BlankLine {
  index: number;
  text: string;
}

/**
 * The applied lines that still hold a blank, in bullet order (an object's
 * whole-number keys are read in ascending order, so no sort is needed).
 *
 * Only lines showing an applied edit: a blank is put there by a rewrite, and a
 * rewrite that is not applied is not in the résumé.
 */
export function linesWithBlanks(lineOverrides: Record<number, string>): BlankLine[] {
  return Object.entries(lineOverrides)
    .map(([key, text]) => ({ index: Number(key), text: text ?? "" }))
    .filter((row) => Number.isFinite(row.index) && firstBlank(row.text) !== null);
}

/** What the button says for this many failing lines. */
export function fixButtonLabel(lines: number): string {
  if (lines > MAX_LINES_PER_REQUEST) return `Fix the first ${MAX_LINES_PER_REQUEST} lines`;
  return lines === 1 ? "Fix this line" : `Fix all ${lines} lines`;
}

/** What is said once the fixes are in, from what actually happened. */
export function fixOutcomeLine(fixed: number, refused: number): string {
  if (fixed > 0) return fixed === 1 ? "Rewrote 1 line." : `Rewrote ${fixed} lines.`;
  return refused > 0 ? "" : "No line needed a rewrite.";
}

/** A line no rewrite passed for, as the card shows it. */
export interface RefusedLine {
  text: string;
  /** What the line still needs, in a few words; empty when no known check names it. */
  needs: string;
}

/** What a line still needs, by the check it fails. */
const CHECK_NEED: Record<string, string> = {
  metrics: "add a measurable result",
  action_leads: "open with an action verb",
  duty_phrases: "drop the duty phrase",
  active_voice: "use the active voice",
  pronouns: "drop the pronoun",
  filler: "drop the filler phrase",
  bullet_length: "keep it between 6 and 40 words",
  verb_variety: "open with a different verb",
  summary_length: "keep it to 75 words",
};

/** "Add a measurable result; keep it between 6 and 40 words." */
export function needsLine(checks: string[]): string {
  const parts: string[] = [];
  for (const check of checks) {
    const need = CHECK_NEED[check];
    if (need && !parts.includes(need)) parts.push(need);
  }
  if (parts.length === 0) return "";
  const joined = parts.join("; ");
  return `${joined.charAt(0).toUpperCase()}${joined.slice(1)}.`;
}

/**
 * The lines the last run could not fix that are still in the résumé as
 * written. A line the person has since edited is no longer the line that was
 * refused, so it leaves the list; if the edit still fails a check, the count
 * of lines to fix carries it.
 */
export function refusedStillInText(unfixed: UnfixedLine[], text: string): RefusedLine[] {
  const haystack = normalizeForMatch(text);
  const out: RefusedLine[] = [];
  const seen = new Set<string>();
  for (const line of unfixed) {
    const norm = normalizeForMatch(line.original);
    if (!norm || seen.has(norm) || !haystack.includes(norm)) continue;
    seen.add(norm);
    out.push({ text: line.original, needs: needsLine(line.checks) });
  }
  return out;
}
