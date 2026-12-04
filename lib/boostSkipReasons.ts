/**
 * Why Optimize left a keyword out, in words.
 *
 * The API classifies every attempted keyword that earned no surviving
 * suggestion (resunova-api `_boost_skip_reasons`). Where it has the model's
 * own reason (a decline) or the story-fit reviewer's (a rewrite it read as
 * bolted on), that reason is more useful than any generic label, so it wins.
 */
export type BoostSkip = {
  keyword: string;
  reason: string;   // not_asked | employer_wording | not_keyword_shaped | over_limit | credential | not_evidenced | no_honest_bridge | validation_failed | does_not_fit | no_score_flip | not_covered
  detail?: string;  // the model's (no_honest_bridge) or the story-fit reviewer's (does_not_fit) own words
};

export const SKIP_REASON_LABEL: Record<string, string> = {
  // The stored requirement list is written by a small model that reads the
  // whole posting, the About-us text included. A live run turned a customer
  // named there ("CNN") into "...14 triggered flows for CNN" on a marketing
  // résumé, so the API no longer works on a name the posting only gives in a
  // list of its customers or an awards line. Say where the word came from;
  // the person can see the posting and check.
  not_asked: "the posting only names it among its customers or awards, so the job doesn't ask you for it",
  // "learn our systems": the employer's sentence, not a skill. Writing it in
  // gave a nurse's bullet "while learning our systems".
  employer_wording: "it's the posting's own phrasing, not a skill to put on a résumé",
  hiring_process: "it's about the interview process, not a skill for past experience",
  employer_product: "it's the employer's own product surface, not a general skill",
  not_keyword_shaped: "a full phrase, not a keyword",
  over_limit: "over the per-run limit — boost again to cover it",
  no_honest_bridge: "no honest match in your experience",
  // Not "lost facts": the same reason covers a rewrite that named a tool or a
  // credential your résumé doesn't show, which the live run hit with a
  // security clearance. Say what is true of all of them.
  validation_failed: "no rewrite passed the accuracy checks",
  not_evidenced: "your résumé doesn't mention it, and honest mode only adds what it shows",
  // A degree, license, certification or clearance. Skipped in every mode,
  // before any rewrite is tried: employers verify these, so writing one in
  // could cost an offer. Protector's voice, never the rulebook's.
  credential: "a credential employers verify, so only you should add it",
  no_score_flip: "couldn't verifiably raise your match",
  does_not_fit: "no bullet of yours could carry it without reading as bolted on",
  not_covered: "didn't make this run — boost again to cover it",
};

/** The model's own words for a decline, and the story-fit reviewer's for a
 *  rewrite it read as bolted on; the generic label otherwise. */
export function skipReasonText(s: BoostSkip): string {
  if ((s.reason === "no_honest_bridge" || s.reason === "does_not_fit") && s.detail) return s.detail;
  return SKIP_REASON_LABEL[s.reason] ?? "couldn't honestly support";
}
