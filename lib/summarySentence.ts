/**
 * A sentence added to the résumé's summary by a fix.
 *
 * The employer's field ("clinical and administrative workflows") on a résumé
 * from another field is answered with one sentence of aim at the end of the
 * summary, not with a bullet that says a past job was in that field. The
 * receipt holds only the added sentence, so Undo takes exactly that back and
 * leaves whatever else the person has typed into the summary since.
 */

const squash = (text: string): string => text.replace(/\s+/g, " ").trim();

/** The part of `next` that `original` did not have. */
export function addedSummarySentence(original: string, next: string, hint?: string): string {
  const before = squash(original).replace(/[.!?]+$/, "");
  const after = squash(next);
  if (before && after.toLowerCase().startsWith(before.toLowerCase())) {
    const rest = after.slice(before.length).replace(/^[.!?\s]+/, "").trim();
    if (rest) return rest;
  }
  const hinted = squash(hint ?? "");
  if (hinted && after.includes(hinted)) return hinted;
  return after;
}

/** `summary` with `sentence` taken out; unchanged when it is no longer there. */
export function withoutSummarySentence(summary: string, sentence: string): string {
  const text = squash(summary);
  const target = squash(sentence);
  if (!target) return text;
  const at = text.toLowerCase().indexOf(target.toLowerCase());
  if (at < 0) return text;
  return squash(`${text.slice(0, at)} ${text.slice(at + target.length)}`);
}

/**
 * `summary` with `sentence` on the end. Unchanged when it already says it,
 * so a bulk pass that answers two rows with one sentence adds it once.
 */
export function appendSummarySentence(summary: string, sentence: string): string {
  const text = squash(summary);
  const add = squash(sentence);
  if (!add) return text;
  if (text.toLowerCase().includes(add.toLowerCase())) return text;
  if (!text) return add;
  return `${/[.!?]$/.test(text) ? text : `${text}.`} ${add}`;
}

/** The summary suggestion, if the server sent one, apart from the bullet rewrites. */
export function splitSummarySuggestion<T extends { target?: string }>(
  list: readonly T[],
): { summary: T | null; bullets: T[] } {
  const isSummary = (s: T) => (s.target ?? "").trim().toLowerCase() === "summary";
  return { summary: list.find(isSummary) ?? null, bullets: list.filter((s) => !isSummary(s)) };
}
