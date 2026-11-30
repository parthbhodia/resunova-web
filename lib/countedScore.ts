/**
 * The Analyze score, counted from the résumé's own text.
 *
 * The score used to be a model's reading of the whole text, taken fresh on
 * every scan. Two reads of identical text differed by 4 points on average, so
 * a person who applied real fixes and pressed "Update score" got the same
 * number back, or a lower one. The API now counts a fixed list of checks
 * (`resume_gui/analysis/checks_score.py`): the same text always scores the
 * same, and a fix moves the score by exactly the check it satisfies.
 *
 * That is what makes this module possible. `POST /api/analyze-recount` takes a
 * text and returns what a scan of that text scores: no model, no account, no
 * scan used. The web calls it as fixes are applied, so the number on screen is
 * the number a save will store, and there is nothing left to "update".
 *
 * RULES:
 *  - Two scores are compared only when both were counted the same way
 *    (`scoreMethod`). A model's 64 beside a counted 78 is not progress.
 *  - A payload that does not parse is treated as no answer. It never becomes
 *    a score.
 */
import { apiFetch } from "@/lib/apiClient";

/** Stamped by the API on every result the checks produced. */
export const COUNTED_SCORE_METHOD = "checks_v1";

/** `resume_analyses.score_source` for a version saved with a counted score. */
export const COUNTED_SCORE_SOURCE = "checks";

export interface ScoreCheck {
  id: string;
  /** The `categoryScores` key this check counts toward. */
  category: string;
  label: string;
  passed: boolean;
  /** 0 to 100. */
  score: number;
  found: number | null;
  total: number | null;
  target: number | null;
  /** The sentence a person reads, with the counts in it. */
  detail: string;
  /** Lines from the résumé that failed the check, at most three. */
  examples: string[];
}

/**
 * What a rewrite or the person's own number can still close: lines that fail
 * a per-line check, and bullets holding a blank such as [X%] with no real
 * figure yet. Counted by the API from the text, like the score.
 */
export interface ToFix {
  lines: number;
  numbers: number;
}

export interface CountedScore {
  scoreMethod: string;
  overallScore: number;
  categoryScores: Record<string, number>;
  categoryRationales: Record<string, string>;
  scoreChecks: ScoreCheck[];
  /** Null from an API that does not send it yet. */
  toFix: ToFix | null;
}

/** The count on a result or a recount, or null when it is absent or malformed. */
export function toFixFrom(raw: unknown): ToFix | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const lines = finite(r.lines);
  const numbers = finite(r.numbers);
  if (lines == null || numbers == null || lines < 0 || numbers < 0) return null;
  return { lines: Math.floor(lines), numbers: Math.floor(numbers) };
}

function finite(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function numberOrNull(v: unknown): number | null {
  return v == null ? null : finite(v);
}

function parseCheck(raw: unknown): ScoreCheck | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const score = finite(r.score);
  if (typeof r.id !== "string" || typeof r.category !== "string" || typeof r.label !== "string") return null;
  if (score == null || typeof r.passed !== "boolean") return null;
  return {
    id: r.id,
    category: r.category,
    label: r.label,
    passed: r.passed,
    score,
    found: numberOrNull(r.found),
    total: numberOrNull(r.total),
    target: numberOrNull(r.target),
    detail: typeof r.detail === "string" ? r.detail : "",
    examples: Array.isArray(r.examples) ? r.examples.filter((x): x is string => typeof x === "string") : [],
  };
}

/** The checks on a result, or an empty list. Malformed rows are left out. */
export function scoreChecksFrom(raw: unknown): ScoreCheck[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(parseCheck).filter((c): c is ScoreCheck => c !== null);
}

/**
 * Parse the recount response, or null when it is not one.
 *
 * Strict on purpose. A half-parsed answer would put a number on screen that
 * no rule produced; no number is the better failure.
 */
export function parseCountedScore(raw: unknown): CountedScore | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const overall = finite(r.overallScore);
  if (overall == null || typeof r.scoreMethod !== "string" || !r.scoreMethod) return null;
  if (!r.categoryScores || typeof r.categoryScores !== "object" || Array.isArray(r.categoryScores)) return null;
  const categoryScores: Record<string, number> = {};
  for (const [key, value] of Object.entries(r.categoryScores as Record<string, unknown>)) {
    const n = finite(value);
    if (n == null) return null;
    categoryScores[key] = n;
  }
  if (Object.keys(categoryScores).length === 0) return null;
  const categoryRationales: Record<string, string> = {};
  if (r.categoryRationales && typeof r.categoryRationales === "object" && !Array.isArray(r.categoryRationales)) {
    for (const [key, value] of Object.entries(r.categoryRationales as Record<string, unknown>)) {
      if (typeof value === "string") categoryRationales[key] = value;
    }
  }
  return {
    scoreMethod: r.scoreMethod,
    overallScore: overall,
    categoryScores,
    categoryRationales,
    scoreChecks: scoreChecksFrom(r.scoreChecks),
    toFix: toFixFrom(r.toFix),
  };
}

/** Whether this result's score was counted by the current rules. */
export function isCountedResult(result: { scoreMethod?: unknown } | null | undefined): boolean {
  return !!result && result.scoreMethod === COUNTED_SCORE_METHOD;
}

/**
 * The sentence to show when the API could not count this résumé, or null.
 *
 * The checks read English. A résumé in another language keeps the model's
 * score, and that score can differ between two scans of the same text. The
 * person is told so: a number that looks counted and is not would be the one
 * claim this module exists to stop making.
 */
export function scoreNotCountedNote(result: { scoreNotCounted?: unknown } | null | undefined): string | null {
  const reason = result?.scoreNotCounted;
  if (typeof reason !== "string" || !reason.trim()) return null;
  if (reason === "language") {
    return "This résumé isn't in English, so this score is our model's reading and can vary between scans.";
  }
  return "This score is our model's reading and can vary between scans.";
}

/**
 * `POST /api/analyze-recount`. Throws when the endpoint is missing, refuses,
 * or answers with something that is not a counted score, so the caller can
 * fall back instead of showing a number.
 */
export async function fetchCountedScore(text: string, signal?: AbortSignal): Promise<CountedScore> {
  const res = await apiFetch("/api/analyze-recount", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ resume_text: text }),
    signal,
  });
  if (!res.ok) throw new Error(`analyze-recount failed (${res.status})`);
  const counted = parseCountedScore(await res.json());
  if (!counted) throw new Error("analyze-recount returned no score");
  return counted;
}

type ScoredResult = {
  overallScore: number;
  categoryScores: Record<string, number | null | undefined>;
  categoryRationales?: Record<string, string | undefined>;
};

/**
 * A result with the counted numbers in place of whatever it had.
 *
 * `jobMatch` is not counted (it needs a posting), so its score and its reason
 * are kept as they were. Everything else about the result (the advice, the
 * bullets, the text) is untouched.
 */
export function withCountedScore<T extends ScoredResult>(result: T, counted: CountedScore): T {
  const categoryScores: Record<string, number | null | undefined> = { ...result.categoryScores };
  const categoryRationales: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(result.categoryRationales ?? {})) {
    if (!(key in counted.categoryScores)) categoryRationales[key] = value;
  }
  for (const [key, value] of Object.entries(counted.categoryScores)) categoryScores[key] = value;
  for (const [key, value] of Object.entries(counted.categoryRationales)) categoryRationales[key] = value;
  return {
    ...result,
    overallScore: counted.overallScore,
    categoryScores,
    categoryRationales,
    scoreChecks: counted.scoreChecks,
    scoreMethod: counted.scoreMethod,
    // The count belongs to the same text as the score. A recount that carries
    // none (an older API) must not leave the scan's count beside its numbers.
    toFix: counted.toFix,
  };
}

/** The checks behind one category's score, in the order the API sent them. */
export function checksForCategory(result: { scoreChecks?: unknown } | null | undefined, category: string): ScoreCheck[] {
  return scoreChecksFrom(result?.scoreChecks).filter((c) => c.category === category);
}

/**
 * The checks to list for a category.
 *
 * With a recount of the edited text in hand, these are the edited text's
 * checks and the category's score with the edits in it: a person who applies
 * a fix sees the line leave the list and the number move, without saving.
 * Otherwise they are the scan's own, and there is no second score to show.
 */
export function checksToShow(
  result: { scoreChecks?: unknown } | null | undefined,
  edited: CountedScore | null | undefined,
  category: string,
): { checks: ScoreCheck[]; withEdits: boolean; score: number | null } {
  if (edited) {
    const checks = edited.scoreChecks.filter((c) => c.category === category);
    if (checks.length > 0) {
      const score = edited.categoryScores[category];
      return { checks, withEdits: true, score: typeof score === "number" ? score : null };
    }
  }
  return { checks: checksForCategory(result, category), withEdits: false, score: null };
}

/** A category has something to act on when one of its checks fails. */
export function categoryHasFailingCheck(result: { scoreChecks?: unknown } | null | undefined, category: string): boolean {
  return checksForCategory(result, category).some((c) => !c.passed);
}
