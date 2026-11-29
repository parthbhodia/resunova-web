/**
 * What an Optimize (Boost) result becomes once the person has accepted,
 * rejected and edited its suggestions.
 *
 * The server's `tailoredText` already has EVERY suggestion applied: each one
 * replaced its `original` bullet with its `suggested` text, an "append" as much
 * as a "rewrite" (an append is a rewrite that extends the bullet; see
 * resunova-api `tailor/apply_rewrites.py`). So rejecting a suggestion means
 * putting its original back, and accepting an edited one means swapping in the
 * edit.
 *
 * Kept out of BoostPanel so the text the person downloads and the rewrites
 * "Use as my résumé" saves come from one rule and cannot disagree: the server
 * writes those rewrites into the saved structured résumé, and the next
 * Optimize run picks its bullets from that structure.
 */

export type BoostSuggestionLike = {
  original: string;
  suggested: string;
  action_type?: "rewrite" | "append";
};

/** The text an accepted suggestion puts in the résumé: the edit, if there is one. */
export function effectiveSuggested(s: BoostSuggestionLike, draft: string | undefined): string {
  return draft && draft.trim() ? draft.trim() : s.suggested;
}

/**
 * The résumé text with only the accepted suggestions applied.
 *
 * A rejected suggestion of either kind restores its original. An earlier
 * version replaced a rejected "append" with nothing, which deleted the bullet
 * it had extended from the preview, the PDF and the résumé saved for future
 * matching.
 */
export function appliedBoostText(
  tailoredText: string,
  suggestions: BoostSuggestionLike[],
  accepted: boolean[],
  drafts: (string | undefined)[],
): string {
  let text = tailoredText;
  suggestions.forEach((s, i) => {
    if (!s.suggested || !text.includes(s.suggested)) return;
    const replacement = accepted[i] ? effectiveSuggested(s, drafts[i]) : s.original;
    text = text.replace(s.suggested, replacement);
  });
  return text.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n");
}

/** The rewrites the person kept, as the server should record them. */
export function acceptedBoostChanges(
  suggestions: BoostSuggestionLike[],
  accepted: boolean[],
  drafts: (string | undefined)[],
): { original: string; suggested: string }[] {
  return suggestions
    .map((s, i) => (accepted[i] ? { original: s.original, suggested: effectiveSuggested(s, drafts[i]) } : null))
    .filter((c): c is { original: string; suggested: string } => !!c && !!c.original && !!c.suggested);
}
