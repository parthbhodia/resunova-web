import { describe, expect, it } from "vitest";
import { gapFixEmptyError, gapFixFailureIsFinal, withOneRetryOnFailure } from "@/lib/gapFixEmptyReason";

/**
 * Which empty gap-fix responses are OUR failures, and which are honest ends.
 *
 * Getting this routing wrong is not cosmetic: two of the four reasons are the
 * product's own outage/over-filtering, and rendering those through the empty
 * state told paying users their experience could not support a requirement.
 * That is the complaint that reached the founder's inbox.
 */
describe("gapFixEmptyError", () => {
  it("raises an outage as an outage", () => {
    expect(gapFixEmptyError("no_llm_output")).toMatch(/try again/i);
  });

  it("raises a fully-filtered batch as our miss, never as a verdict", () => {
    // The model wrote rewrites; our validators dropped every one. Production
    // logs show this on a candidate's STRONGEST match. The copy owns it and
    // offers the retry that genuinely works.
    const msg = gapFixEmptyError("all_filtered");
    expect(msg).toMatch(/our accuracy checks/i);
    expect(msg).not.toMatch(/your résumé|your experience|doesn't have/i);
  });

  it("lets the honest outcomes reach the empty state", () => {
    // One empty model pass and a deterministic refusal are not errors; the
    // expansion's empty copy handles them without judging the candidate.
    expect(gapFixEmptyError("none_proposed")).toBeNull();
    expect(gapFixEmptyError("not_evidenced")).toBeNull();
    expect(gapFixEmptyError(undefined)).toBeNull();
    expect(gapFixEmptyError("")).toBeNull();
  });
});

/**
 * The client's own retry: founder-directed 2026-08-14, "we should retry on
 * our own till we pass it and not leave on to the users". One fresh pass on
 * a retryable empty, never on a verdict, never more than one.
 */
describe("withOneRetryOnFailure", () => {
  const attempts = <T,>(results: T[]) => {
    let i = 0;
    const fn = async () => results[Math.min(i++, results.length - 1)];
    return { fn, calls: () => i };
  };

  it("retries a retryable empty once and returns the recovery", async () => {
    const { fn, calls } = attempts([
      { usable: [], failure: "our miss" },
      { usable: ["fix"], failure: null },
    ]);
    const out = await withOneRetryOnFailure(fn);
    expect(calls()).toBe(2);
    expect(out.usable).toEqual(["fix"]);
    expect(out.failure).toBeNull();
  });

  it("does not touch a first-pass success", async () => {
    const { fn, calls } = attempts([{ usable: ["fix"], failure: null }]);
    await withOneRetryOnFailure(fn);
    expect(calls()).toBe(1);
  });

  it("never re-argues a verdict empty", async () => {
    // failure null + nothing usable = none_proposed / not_evidenced. The
    // model saying nothing IS an answer; a retry here burns money to argue.
    const { fn, calls } = attempts([{ usable: [], failure: null }]);
    const out = await withOneRetryOnFailure(fn);
    expect(calls()).toBe(1);
    expect(out.failure).toBeNull();
  });

  it("stops after the one retry, surfacing the failure", async () => {
    const { fn, calls } = attempts([
      { usable: [], failure: "our miss" },
      { usable: [], failure: "our miss again" },
      { usable: ["never reached"], failure: null },
    ]);
    const out = await withOneRetryOnFailure(fn);
    expect(calls()).toBe(2);
    expect(out.failure).toBe("our miss again");
  });
});

describe("a requirement that is a credential", () => {
  // The API refuses a degree, license, certification or clearance in every
  // mode, before any rewrite is tried. The empty state's "tell us what you
  // did" form would send the same request to the same refusal.
  it("gets its own words, in the protector's voice", () => {
    const msg = gapFixEmptyError("credential");
    expect(msg).toMatch(/credential/i);
    expect(msg).toMatch(/Education or Certifications/);
    expect(msg).not.toMatch(/try again/i);
    expect(msg).not.toMatch(/\s—\s/);
  });

  it("is final, and nothing else is", () => {
    expect(gapFixFailureIsFinal("credential")).toBe(true);
    for (const r of ["no_llm_output", "all_filtered", "none_proposed", "not_evidenced", undefined]) {
      expect(gapFixFailureIsFinal(r)).toBe(false);
    }
  });

  it("is not asked again", async () => {
    let calls = 0;
    const out = await withOneRetryOnFailure(async () => {
      calls += 1;
      return { failure: "a credential", final: true };
    });
    expect(calls).toBe(1);
    expect(out.failure).toBe("a credential");
  });

  it("a retryable failure is still asked once more", async () => {
    let calls = 0;
    await withOneRetryOnFailure(async () => {
      calls += 1;
      return { failure: "outage", final: false };
    });
    expect(calls).toBe(2);
  });
});
