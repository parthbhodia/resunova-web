/**
 * Experience job titles: parse the preview header line, pick which role to
 * retitle, and decide when a posting-aligned title is defensible.
 *
 * The paper already lets you click-edit `exp.N.head`, but until this module
 * those edits were cosmetic: applyFieldOverridesToStructured skipped non-bullet
 * paths, so the scorer and the structured doc kept the old role. Role title
 * changes now write through the same override map as bullets.
 *
 * Aggressive mode may OFFER to retitle one existing role toward the posting.
 * It never invents an employer or a new job, and not every title can change:
 * see "WHICH TITLES MAY CHANGE" below. The user can still type any title.
 */

import { resolveTailoringMode } from "@/lib/tailoringModeDefault";
import { titleFromGluedLine } from "@/lib/gluedHeader";

export function titlesEqual(a: string, b: string): boolean {
  return normalizeTitle(a) === normalizeTitle(b);
}

function normalizeTitle(s: string): string {
  return String(s ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function looksLikeDates(s: string): boolean {
  const t = String(s ?? "").trim();
  if (!t) return false;
  if (/\b(19|20)\d{2}\b/.test(t)) return true;
  if (/\b(present|current)\b/i.test(t)) return true;
  if (/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\b/i.test(t)) return true;
  return false;
}

/** Same order AnalyzeLiveResumeBody uses: role | company | location | dates. */
export function experienceHeaderLine(entry: {
  role?: string;
  company?: string;
  location?: string;
  dates?: string;
}): string {
  return [entry.role, entry.company, entry.location, entry.dates]
    .map((p) => (p ?? "").trim())
    .filter(Boolean)
    .join(" | ");
}

export function splitExperienceHeader(line: string): string[] {
  return String(line ?? "")
    .split(/\s*\|\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/**
 * Write a preview header line back onto a structured experience row.
 *
 * One segment is a title-only edit (company/dates stay). More segments follow
 * the header order, with a date-looking last piece landing in `dates`.
 */
export function applyHeaderLineToExperience<T extends {
  role?: string;
  company?: string;
  location?: string;
  dates?: string;
}>(entry: T, line: string): T {
  // A line saved glued together (no separators) carries the title before the
  // company name; take only that. See lib/gluedHeader.ts.
  const glued = titleFromGluedLine(line, entry.company);
  if (glued) {
    entry.role = glued;
    return entry;
  }
  const parts = splitExperienceHeader(line);
  if (!parts.length) return entry;
  entry.role = parts[0];
  if (parts.length === 1) return entry;
  if (parts.length === 2) {
    if (looksLikeDates(parts[1])) entry.dates = parts[1];
    else entry.company = parts[1];
    return entry;
  }
  entry.company = parts[1];
  if (parts.length === 3) {
    if (looksLikeDates(parts[2])) entry.dates = parts[2];
    else entry.location = parts[2];
    return entry;
  }
  entry.location = parts[2];
  entry.dates = parts.slice(3).join(" | ");
  return entry;
}

export function effectiveExperienceRole(
  entry: { role?: string } | undefined,
  index: number,
  overrides?: Record<string, string>,
): string {
  const roleOver = overrides?.[`exp.${index}.role`]?.trim();
  if (roleOver) return roleOver;
  const headOver = overrides?.[`exp.${index}.head`]?.trim();
  if (headOver) {
    const glued = titleFromGluedLine(headOver, (entry as { company?: string } | undefined)?.company);
    if (glued) return glued;
    const first = splitExperienceHeader(headOver)[0];
    if (first) return first;
  }
  const own = (entry?.role ?? "").trim();
  return titleFromGluedLine(own, (entry as { company?: string } | undefined)?.company) ?? own;
}

/**
 * WHICH TITLES MAY CHANGE.
 *
 * A job title is checked by employers, so the app renames one only when the
 * new title says the same job in the posting's words. Field case that set
 * these rules: one bulk pass stamped "Software Development Engineer II,
 * Special Projects" (the posting's own level and team) on all three of a
 * person's jobs, a research assistantship included.
 *
 *   1. Same kind of job. Developer, engineer and programmer are one kind;
 *      otherwise the role word must be the same, and for a broad role word
 *      (manager, analyst, ...) one more word must match too.
 *   2. A research, teaching, student or intern role is never renamed.
 *   3. The posting's level ("II", "Senior") and team (after a comma or dash)
 *      are never copied. The person keeps the level their own title states.
 *
 * These gate what the APP proposes. A title the person types is theirs.
 */

const TRAINING_ROLE =
  /\b(intern|internship|co-?op|student|trainee|apprentice|fellow|volunteer|(research|teaching|graduate|lab) assistant)\b/i;

const LEVEL_WORDS = new Set([
  "senior", "sr", "junior", "jr", "staff", "principal", "lead", "associate",
  "distinguished", "entry", "mid", "level", "i", "ii", "iii", "iv", "v",
  "1", "2", "3", "4", "5",
]);

const ENGINEERING_WORDS = new Set(["engineer", "developer", "programmer", "sde", "swe"]);

/** Role words too broad to prove two titles are the same job. */
const BROAD_ROLE_WORDS = new Set([
  "manager", "analyst", "specialist", "consultant", "coordinator", "director",
  "officer", "administrator", "representative", "assistant", "advisor", "head",
]);

function titleWords(s: string): string[] {
  return String(s ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9+#]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

/** The title without a team or department: text after a comma, dash, bar or bracket. */
function withoutTeam(title: string): string {
  return String(title ?? "")
    .split(/\s*(?:,|\(|\[|\||\s[-–—]\s|–|—)/)[0]
    .trim();
}

/**
 * A posting's title reduced to the job itself: no level, no team.
 * "Software Development Engineer II, Special Projects" -> "Software Development Engineer".
 */
export function postingCoreTitle(title: string): string {
  return withoutTeam(title)
    .split(/\s+/)
    .filter((w) => !LEVEL_WORDS.has(w.toLowerCase().replace(/[^a-z0-9]/g, "")))
    .join(" ")
    .trim();
}

/** Level words the person's own title opens with ("Senior", "Lead"). */
function ownLevelPrefix(title: string): string {
  const out: string[] = [];
  for (const w of withoutTeam(title).split(/\s+/)) {
    if (!LEVEL_WORDS.has(w.toLowerCase().replace(/[^a-z0-9]/g, ""))) break;
    out.push(w);
  }
  return out.join(" ");
}

/** Level the person's own title ends with ("Software Engineer II"). */
function ownLevelSuffix(title: string): string {
  const words = withoutTeam(title).split(/\s+/);
  const last = words[words.length - 1] ?? "";
  return words.length > 1 && /^(i{1,3}|iv|v|[1-5])$/i.test(last) ? last : "";
}

function roleWord(core: string): string {
  const words = titleWords(core);
  const eng = [...words].reverse().find((w) => ENGINEERING_WORDS.has(w));
  if (eng) return "engineer";
  return (words[words.length - 1] ?? "").replace(/s$/, "");
}

function sameKindOfJob(currentCore: string, nextCore: string): boolean {
  const a = roleWord(currentCore);
  const b = roleWord(nextCore);
  if (!a || !b || a !== b) return false;
  if (!BROAD_ROLE_WORDS.has(a)) return true;
  const rest = (core: string) => new Set(titleWords(core).filter((w) => w.replace(/s$/, "") !== a));
  const other = rest(nextCore);
  return [...rest(currentCore)].some((w) => other.has(w));
}

export type TitleChangeVerdict =
  | { ok: true; title: string }
  | { ok: false; reason: "empty" | "same" | "training_role" | "different_job" };

/**
 * May the app rename `current` toward `toward` (a posting's title or a
 * model's suggestion), and to what exactly? See the rules above.
 */
export function titleChangeVerdict(current: string, toward: string): TitleChangeVerdict {
  const from = String(current ?? "").trim();
  const core = postingCoreTitle(toward);
  if (!from || !core) return { ok: false, reason: "empty" };
  if (TRAINING_ROLE.test(from)) return { ok: false, reason: "training_role" };
  if (!sameKindOfJob(postingCoreTitle(from), core)) return { ok: false, reason: "different_job" };
  const title = [ownLevelPrefix(from), core, ownLevelSuffix(from)].filter(Boolean).join(" ");
  if (titlesEqual(from, title)) return { ok: false, reason: "same" };
  return { ok: true, title };
}

/** One line for the person when a title was left alone. Empty when nothing needs saying. */
export function titleKeptReason(current: string, toward: string): string {
  const v = titleChangeVerdict(current, toward);
  if (v.ok) return "";
  if (v.reason === "training_role") {
    return "Title kept: a research, student or intern role is never renamed to match a posting.";
  }
  if (v.reason === "different_job") {
    return `Title kept: ${current.trim()} and ${postingCoreTitle(toward)} are different kinds of job.`;
  }
  return "";
}

/**
 * The title the app may apply without the person typing it, or null.
 * Not always `suggested` as given: the level and team are taken out.
 */
export function defensibleRoleTitle(current: string, suggested: string): string | null {
  const v = titleChangeVerdict(current, suggested);
  return v.ok ? v.title : null;
}

function significantTitleTokens(s: string): string[] {
  const stop = new Set(["and", "the", "of", "for", "to", "in", "at", "a", "an", "or", "sr", "jr"]);
  return normalizeTitle(s)
    .split(/\s+/)
    .filter((t) => t.length > 1 && !stop.has(t));
}

/** Closest existing role: employer match, then current title, then JD overlap, else most recent (index 0). */
export function pickExperienceIndex(
  experience: ReadonlyArray<{ role?: string; company?: string }>,
  opts?: { employer?: string; currentRole?: string; jdTitle?: string },
): number {
  if (!experience.length) return -1;
  const wantCo = (opts?.employer ?? "").trim().toLowerCase();
  if (wantCo) {
    const i = experience.findIndex((e) => {
      const company = (e.company ?? "").trim().toLowerCase();
      const label = [e.role, e.company].map((s) => (s ?? "").trim()).filter(Boolean).join(" ").toLowerCase();
      if (company === wantCo || label === wantCo) return true;
      if (company.length >= 3 && wantCo.length >= 3) {
        return company.includes(wantCo) || wantCo.includes(company);
      }
      return false;
    });
    if (i >= 0) return i;
  }
  const wantRole = (opts?.currentRole ?? "").trim().toLowerCase();
  if (wantRole) {
    const i = experience.findIndex((e) => (e.role ?? "").trim().toLowerCase() === wantRole);
    if (i >= 0) return i;
  }
  const jd = (opts?.jdTitle ?? "").trim();
  if (jd) {
    const jdTokens = new Set(significantTitleTokens(jd));
    let best = 0;
    let bestScore = -1;
    experience.forEach((e, i) => {
      const overlap = significantTitleTokens(e.role ?? "").filter((t) => jdTokens.has(t)).length;
      if (overlap > bestScore) {
        bestScore = overlap;
        best = i;
      }
    });
    return best;
  }
  return 0;
}

/**
 * The one role the app may offer to rename toward the posting: the most
 * recent role whose title is allowed to change. -1 when none is.
 * (Word overlap is the wrong test here: "Research Assistant – Software
 * Developer" shares more words with an engineering posting than "Senior
 * Fullstack Developer" does, and it is the one that must not change.)
 */
export function renameableRoleIndex(
  experience: ReadonlyArray<{ role?: string }>,
  jdTitle: string,
): number {
  const jd = String(jdTitle ?? "").trim();
  if (!jd) return -1;
  return experience.findIndex((e) => titleChangeVerdict(e.role ?? "", jd).ok);
}

export type RoleTitleSuggestion = {
  suggested_role?: string;
  original_role?: string;
  employer?: string;
};

/**
 * Decide which suggestions may OFFER a retitle.
 *
 * Only a title the writer proposed is kept, only in aggressive mode, only on
 * the one role closest to the posting, and only in the form
 * `titleChangeVerdict` allows. The posting's title is never filled in for a
 * suggestion that came without one: that fallback is what renamed every job
 * on a résumé in one bulk pass. Applying an offer is a separate, explicit
 * choice (see `allowRetitle` in ResumeBuilder's applyGapFixes).
 */
export function attachAggressiveRoleTitle<T extends RoleTitleSuggestion>(
  suggestions: T[],
  experience: ReadonlyArray<{ role?: string; company?: string }>,
  jdTitle: string,
  mode: string | null | undefined,
): T[] {
  const strip = (s: T): T => (s.suggested_role ? { ...s, suggested_role: undefined } : s);
  if (resolveTailoringMode(mode) !== "aggressive" || !experience.length) {
    return suggestions.map(strip);
  }
  const jd = jdTitle.trim();
  const closest = jd ? renameableRoleIndex(experience, jd) : 0;
  return suggestions.map((s) => {
    if (!s.suggested_role?.trim()) return s;
    const idx = pickExperienceIndex(experience, {
      employer: s.employer,
      currentRole: s.original_role,
      jdTitle: jd,
    });
    if (idx !== closest) return strip(s);
    const current = (experience[idx].role ?? "").trim();
    const title = defensibleRoleTitle(current, s.suggested_role);
    if (!title) return strip(s);
    return { ...s, suggested_role: title, original_role: s.original_role?.trim() || current };
  });
}
