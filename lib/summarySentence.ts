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
