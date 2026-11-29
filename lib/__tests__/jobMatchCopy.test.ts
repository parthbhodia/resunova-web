/**
 * One percentage per job surface, and a sentence saying what it weighs.
 *
 * The job pane printed the feed's weighted match ("72%") and, a few lines down,
 * the raw requirement count as a second percentage ("You're 45% there"). Both
 * were honest; together they read as a contradiction about one job.
 */
import { describe, expect, it } from "vitest";
import { JOB_MATCH_WEIGHTING, jobMatchCountLine, jobMatchMissingLine } from "@/lib/jobMatchCopy";
import { skipReasonText } from "@/lib/boostSkipReasons";

describe("job match copy", () => {
  it("the count line keeps the count and says what the % weighs", () => {
    const line = jobMatchCountLine(9, 20);
    expect(line).toContain("matches 9 of 20 extracted requirements");
    expect(line).toContain(JOB_MATCH_WEIGHTING);
  });

  it("the weighting sentence names what the API leaves out", () => {
    // _feed_match_score skips the responsibilities bucket and weights generic
    // soft skills at about a third; a sentence that stops saying so is wrong.
    expect(JOB_MATCH_WEIGHTING).toMatch(/duties/);
    expect(JOB_MATCH_WEIGHTING).toMatch(/soft skills/);
  });

  it("the missing line never states a second percentage", () => {
    for (const n of [0, 1, 11]) expect(jobMatchMissingLine(n)).not.toMatch(/%/);
    expect(jobMatchMissingLine(11)).toBe("11 still missing. Add a few below to stand out.");
    expect(jobMatchMissingLine(0)).toBe("Every requirement covered. You're ready to apply.");
  });
});

describe("Optimize skip reasons", () => {
  it("the story-fit reviewer's own reason wins over the generic label", () => {
    expect(skipReasonText({ keyword: "Kafka", reason: "does_not_fit", detail: "a schema bullet with streaming bolted on" }))
      .toBe("a schema bullet with streaming bolted on");
  });

  it("without a reason the generic label says what happened", () => {
    expect(skipReasonText({ keyword: "Kafka", reason: "does_not_fit" })).toMatch(/bolted on/);
  });

  it("a failed check does not claim a cause it cannot know", () => {
    // validation_failed also covers a credential or an invented tool.
    expect(skipReasonText({ keyword: "Secret clearance", reason: "validation_failed" })).not.toMatch(/lost facts/);
  });

  it("an honest-mode refusal says why", () => {
    expect(skipReasonText({ keyword: "GraphQL", reason: "not_evidenced" })).toMatch(/honest mode/);
  });

  it("a keyword the job never asks for says where the word came from", () => {
    const text = skipReasonText({ keyword: "CNN", reason: "not_asked" });
    expect(text).toMatch(/among its customers or awards/);
    expect(text).toMatch(/doesn't ask you for it/);
    // Not the catch-all: that one reads as a verdict about the person.
    expect(text).not.toBe("couldn't honestly support");
  });

  it("the posting's own phrasing is named as that, and never as a missing skill", () => {
    const text = skipReasonText({ keyword: "learn our systems", reason: "employer_wording" });
    expect(text).toMatch(/posting's own phrasing/);
    expect(text).not.toMatch(/your experience|honest/);
  });

  it("an unknown reason still reads as a reason", () => {
    expect(skipReasonText({ keyword: "Kafka", reason: "something_new" })).toBe("couldn't honestly support");
  });

  it("names a skipped credential as one, in the protector's voice", () => {
    // The API skips a degree, license, certification or clearance before any
    // rewrite is tried. The unknown-reason fallback would say we "couldn't
    // honestly support" it, which reads as a verdict on the person.
    const text = skipReasonText({ keyword: "Top Secret", reason: "credential" });
    expect(text).toMatch(/credential/);
    expect(text).not.toBe("couldn't honestly support");
    expect(text).not.toMatch(/won't|refuse|never/i);
  });
});
