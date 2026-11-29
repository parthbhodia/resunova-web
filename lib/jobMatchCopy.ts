/**
 * What the job match % weighs, said the same way everywhere it is shown.
 *
 * The % on a job (card, job pane, Optimize) is the feed's ranking score: it
 * weighs tools and qualifications most, counts generic soft skills at about a
 * third, and leaves duties out (resunova-api `_feed_match_score`, validated on
 * blind ratings as the better ranking). The "N of M" count beside it counts
 * every extracted requirement, duties included. So "72%" above "9 of 20" was
 * two honest numbers that read as a contradiction, and the job pane went one
 * further by printing the count as a second percentage ("You're 45% there").
 *
 * The fix is one percentage per surface and one sentence saying what it
 * weighs, not a second formula (founder-approved 2026-11-28). Change the
 * weighting in the API and this sentence changes with it, or it becomes the
 * kind of claim this file exists to prevent.
 */
export const JOB_MATCH_WEIGHTING =
  "The match % weighs tools and qualifications most, counts soft skills lightly and leaves duties out.";

/** "Your résumé matches 9 of 20 extracted requirements. The match % weighs …" */
export function jobMatchCountLine(matched: number, total: number): string {
  return `Your résumé matches ${matched} of ${total} extracted requirements. ${JOB_MATCH_WEIGHTING}`;
}

/** The requirements block's line: counts only, never a second percentage. */
export function jobMatchMissingLine(missing: number): string {
  if (missing <= 0) return "Every requirement covered. You're ready to apply.";
  return `${missing} still missing. Add a few below to stand out.`;
}
