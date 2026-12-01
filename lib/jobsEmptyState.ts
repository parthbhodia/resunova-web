/**
 * What the jobs feed says when a search or the filters leave nothing.
 *
 * Field case, 2026-12-01: "fashion designer" with Experience: Senior showed
 * "No openings in this window: try a wider posting-age filter", which blamed a
 * filter that was not the cause and hid the one that was. The page now names
 * the filters that are on, says when it is showing results outside them, and
 * says so plainly when no job title holds the words at all.
 */

export type ActiveFilters = {
  experience?: readonly string[];
  workModels?: readonly string[];
  /** The posting-age label when it is not the default, e.g. "Past week". */
  age?: string | null;
  jobType?: string | null;
  location?: string | null;
  /** Filters under "More" that are on. */
  more?: number;
};

/** The filters that are on, as a person would name them. */
export function activeFilterNames(f: ActiveFilters): string[] {
  const out: string[] = [];
  if (f.experience?.length) out.push(`Experience: ${f.experience.join(", ")}`);
  if (f.workModels?.length) out.push(f.workModels.join(", "));
  if (f.age) out.push(`Posted: ${f.age}`);
  if (f.jobType) out.push(f.jobType);
  if (f.location) out.push(f.location);
  if (f.more) out.push(f.more === 1 ? "1 more filter" : `${f.more} more filters`);
  return out;
}

function list(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** Heading over the results shown outside the filters. */
export function outsideFiltersNote(search: string, names: string[]): string {
  const what = search.trim() ? `“${search.trim()}”` : "this search";
  return names.length
    ? `Nothing matched ${what} with ${list(names)}. Showing matches outside your filters.`
    : `Nothing matched ${what} in your current view. Showing matches outside it.`;
}

/** The card shown when nothing matches, even with the filters dropped. */
export function emptyCardCopy(search: string, names: string[]): { title: string; body: string } {
  const q = search.trim();
  if (q) {
    return {
      title: `No US job titles contain “${q}” right now`,
      body: names.length
        ? `We also searched without your filters (${list(names)}). Try a shorter or more general title, or a single word from it.`
        : "Try a shorter or more general title, or a single word from it. The feed is restocked by scans of company career boards several times a day.",
    };
  }
  return {
    title: "No openings match your filters",
    body: names.length
      ? `Try turning off ${list(names)}.`
      : "The feed is restocked by scans of company career boards several times a day.",
  };
}
