/**
 * "Similar roles" for a public job page.
 *
 * A visitor landing on /jobs/<id> from search has exactly two exits today:
 * apply on the company's site, or sign up. Both leave the page. These give a
 * third that stays on the site, and they interlink roughly a thousand pages
 * that currently sit as near-orphans in the sitemap.
 *
 * ⚠️ THREE RULES THIS FILE EXISTS TO HOLD.
 *
 * 1. SIMILARITY COMES FROM THE ROLE, NEVER FROM METADATA ALONE. A nursing post
 *    and a backend post can share "Full-time" and "Remote" and are not similar
 *    in any sense a reader would accept. A candidate must share at least one
 *    role word with the current title or it is dropped outright, however much
 *    else it has in common. A level word ("Senior", "Director") is not a role
 *    word. Level and metadata only ORDER what the role words admitted.
 *
 * 2. NOTHING HERE CLAIMS A MATCH. The reader is signed out and has uploaded no
 *    résumé, so any percentage would be invented. The card says why a posting
 *    is near this one ("Senior · Remote · Fintech"), never how well it suits
 *    the person reading it.
 *
 * 3. A SHORT LIST IS WORSE THAN NO LIST. One lonely link under a heading reads
 *    as a broken section, so the caller renders nothing below MIN_SIMILAR.
 *
 * "Similar roles" asks the API for a posting's nearest neighbours by embedding
 * first (`fetchSimilarJobs` in lib/publicJobs.ts). The title words here are the
 * fallback: no stored vector, too few neighbours, or a failed call. Their pool
 * is the public index (~1,000 freshest postings), not the whole corpus. Neither
 * path is a ranking of every job we hold, and neither may be described to a
 * reader as the best match.
 */
import type { PublicJob } from "@/lib/publicJobs";

/** Below this many results the caller renders no card at all. */
export const MIN_SIMILAR = 2;

/** Most rows a card shows. */
export const MAX_SIMILAR = 5;

/**
 * Words that carry no role meaning. Deliberately SHORT: seniority words
 * ("senior", "staff", "lead") and domain words ("backend", "clinical") still
 * carry signal (see LEVEL_WORDS for what seniority may and may not do), so
 * only true connectives and job-board filler belong here. A long stoplist would strip titles down to nothing and let unrelated
 * roles match on whatever survived.
 */
const STOP = new Set([
  "a", "an", "and", "at", "for", "in", "of", "or", "the", "to", "with",
  "job", "jobs", "role", "opening", "opportunity", "hiring", "new",
  "i", "ii", "iii", "iv", "sr", "jr",
]);

/**
 * Words that say how senior a posting is, not what the job is. They may order
 * candidates but never admit one: "Senior AI Engineer" and "Senior Director,
 * Commercial Finance" share a level and nothing else.
 *
 * "manager" is deliberately absent. In Product, Account or Program Manager it
 * is the role itself.
 */
const LEVEL_WORDS = new Set([
  "senior", "junior", "staff", "lead", "principal",
  "director", "head", "chief", "vice", "president", "vp", "avp", "svp", "evp",
  "intern", "internship", "entry", "mid", "level",
]);

/** Added when two titles share a level. Smaller than any metadata weight. */
const SHARED_LEVEL_BONUS = 0.5;

/** Meaningful lowercase words in a title. */
export function titleTokens(title: string): Set<string> {
  const words = title
    .toLowerCase()
    .replace(/[^a-z0-9+#.\s-]/g, " ")
    .split(/[\s\-/]+/)
    // ⚠️ Strips a TRAILING DOT ONLY. A broader trim of [.+#] looks tidier and
    // silently destroys the tokens that matter most here: "c++" becomes "c"
    // and ".net" becomes "net", so a C++ role would match any title with a
    // stray "C". A trailing dot is sentence punctuation; a dot inside the word
    // ("node.js") and a leading dot (".net") are part of the name.
    .map((w) => w.replace(/\.+$/, ""))
    .filter((w) => w.length >= 2 && !STOP.has(w));
  return new Set(words);
}

/**
 * Splits a title's words into what the job is and how senior it is.
 *
 * "associate" depends on position: it is a level when it opens the title
 * ("Associate Product Manager") and the role when it does not ("Sales
 * Associate").
 */
function splitTitle(title: string): { role: Set<string>; level: Set<string> } {
  const role = new Set<string>();
  const level = new Set<string>();
  [...titleTokens(title)].forEach((word, i) => {
    const isLevel = LEVEL_WORDS.has(word) || (word === "associate" && i === 0);
    (isLevel ? level : role).add(word);
  });
  return { role, level };
}

/** Shared words over the smaller set, 0..1. */
function overlapRatio(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const t of a) if (b.has(t)) shared += 1;
  return shared / Math.min(a.size, b.size);
}

/**
 * How much two titles share, 0..1.
 *
 * Divides by the SMALLER set on purpose: "Software Engineer" inside "Senior
 * Software Engineer, Platform" is a strict generalisation of the same role and
 * should score 1, which dividing by the union would punish for being shorter.
 */
export function titleOverlap(a: string, b: string): number {
  return overlapRatio(titleTokens(a), titleTokens(b));
}

function sameish(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/** A repost key: the same role at the same employer, however it is worded. */
function identity(job: PublicJob): string {
  return `${job.companySlug || job.company}`.toLowerCase() + "::" + job.title.trim().toLowerCase();
}

export function scoreSimilarity(current: PublicJob, candidate: PublicJob): number {
  const a = splitTitle(current.title);
  const b = splitTitle(candidate.title);
  const overlap = overlapRatio(a.role, b.role);
  // Rule 1. No shared role word, no similarity, whatever the level or the
  // metadata says.
  if (overlap <= 0) return 0;
  // Role words only, so a shared level counts once, in the bonus below.
  let score = overlap * 4;
  if (overlapRatio(a.level, b.level) > 0) score += SHARED_LEVEL_BONUS;
  if (sameish(current.industry, candidate.industry)) score += 2;
  if (sameish(current.workModel, candidate.workModel)) score += 1.5;
  if (sameish(current.employmentType, candidate.employmentType)) score += 1;
  return score;
}

function postedTime(job: PublicJob): number {
  if (!job.postedAt) return 0;
  const t = Date.parse(job.postedAt);
  return Number.isFinite(t) ? t : 0;
}

type PickOptions = { limit?: number };

/**
 * Roles like this one at OTHER employers, best first.
 *
 * Same-company postings are excluded here and surfaced by `pickMoreAtCompany`
 * instead: a single employer with many open roles would otherwise fill the
 * whole card and "similar roles" would quietly mean "more of this company".
 */
export function pickSimilarJobs(
  current: PublicJob,
  pool: readonly PublicJob[],
  { limit = MAX_SIMILAR }: PickOptions = {},
): PublicJob[] {
  const currentId = identity(current);
  const seen = new Set<string>([currentId]);
  const scored: Array<{ job: PublicJob; score: number }> = [];

  for (const candidate of pool) {
    if (candidate.id === current.id) continue;
    if (sameish(candidate.companySlug || candidate.company, current.companySlug || current.company)) continue;
    const key = identity(candidate);
    if (seen.has(key)) continue;
    const score = scoreSimilarity(current, candidate);
    if (score <= 0) continue;
    seen.add(key);
    scored.push({ job: candidate, score });
  }

  scored.sort((a, b) => (b.score - a.score) || (postedTime(b.job) - postedTime(a.job)));
  return scored.slice(0, Math.max(0, limit)).map((s) => s.job);
}

/** Other open roles at the same employer, newest first. */
export function pickMoreAtCompany(
  current: PublicJob,
  pool: readonly PublicJob[],
  { limit = MAX_SIMILAR }: PickOptions = {},
): PublicJob[] {
  const seen = new Set<string>([identity(current)]);
  const rows: PublicJob[] = [];
  for (const candidate of pool) {
    if (candidate.id === current.id) continue;
    if (!sameish(candidate.companySlug || candidate.company, current.companySlug || current.company)) continue;
    const key = identity(candidate);
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push(candidate);
  }
  rows.sort((a, b) => postedTime(b) - postedTime(a));
  return rows.slice(0, Math.max(0, limit));
}

/**
 * The one-line reason a posting sits in the list. Facts about the POSTING,
 * never a claim about the reader (rule 2). Empty when the posting states
 * nothing worth printing, which the caller renders as nothing rather than as
 * an empty separator run.
 */
export function similarityReason(job: Pick<PublicJob, "location" | "workModel" | "employmentType">, labels: {
  workModel?: (v: string) => string | null;
  employmentType?: (v: string) => string | null;
} = {}): string {
  const bits = [
    job.location || null,
    job.workModel ? (labels.workModel?.(job.workModel) ?? job.workModel) : null,
    job.employmentType ? (labels.employmentType?.(job.employmentType) ?? job.employmentType) : null,
  ].filter((b): b is string => !!b && b.trim().length > 0);
  return bits.join(" · ");
}
