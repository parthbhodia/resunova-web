/**
 * The counted score, on the web.
 *
 * The API counts the score from the résumé's text, so the web can ask what any
 * text scores and get the number a scan of it would give. These hold the three
 * things that must stay true on this side: a reply that is not a score never
 * becomes one, the counted numbers replace a result's own without touching
 * anything else, and the job match (which is not counted) is left alone.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  COUNTED_SCORE_METHOD,
  categoryHasFailingCheck,
  checksForCategory,
  checksToShow,
  fetchCountedScore,
  isCountedResult,
  parseCountedScore,
  scoreChecksFrom,
  scoreNotCountedNote,
  toFixFrom,
  withCountedScore,
  type CountedScore,
} from "@/lib/countedScore";

const apiResponse = vi.fn();
const sent: Array<{ path: string; init: RequestInit | undefined }> = [];

vi.mock("@/lib/apiClient", () => ({
  apiFetch: (path: string, init?: RequestInit) => {
    sent.push({ path, init });
    const r = apiResponse();
    return Promise.resolve({
      ok: r.ok !== false,
      status: r.status ?? 200,
      json: () => Promise.resolve(r.body),
    });
  },
}));

const check = (over: Record<string, unknown> = {}) => ({
  id: "metrics",
  category: "quantification",
  label: "Measurable results",
  passed: false,
  score: 50,
  found: 2,
  total: 5,
  target: 4,
  detail: "2 of 5 bullets state a measurable result. Aim for 4.",
  examples: ["Wrote pipelines for the pricing team"],
  ...over,
});

const payload = (over: Record<string, unknown> = {}) => ({
  scoreMethod: "checks_v1",
  overallScore: 78,
  categoryScores: { quantification: 50, atsCompatibility: 100 },
  categoryRationales: { quantification: "2 of 5 bullets state a measurable result. Aim for 4." },
  scoreChecks: [check(), check({ id: "email", category: "atsCompatibility", label: "Email address", passed: true, score: 100, examples: [] })],
  ...over,
});

beforeEach(() => {
  apiResponse.mockReset();
  sent.length = 0;
});

describe("reading the reply", () => {
  it("reads a complete counted score", () => {
    const counted = parseCountedScore(payload());
    expect(counted?.overallScore).toBe(78);
    expect(counted?.scoreMethod).toBe("checks_v1");
    expect(counted?.categoryScores).toEqual({ quantification: 50, atsCompatibility: 100 });
    expect(counted?.scoreChecks).toHaveLength(2);
    expect(counted?.scoreChecks[0].examples).toEqual(["Wrote pipelines for the pricing team"]);
  });

  it.each([
    ["null", null],
    ["a string", "78"],
    ["no overall score", payload({ overallScore: undefined })],
    ["an overall score as text", payload({ overallScore: "78" })],
    ["an overall score that is not a number", payload({ overallScore: Number.NaN })],
    ["no method", payload({ scoreMethod: undefined })],
    ["an empty method", payload({ scoreMethod: "" })],
    ["no category scores", payload({ categoryScores: undefined })],
    ["empty category scores", payload({ categoryScores: {} })],
    ["category scores as a list", payload({ categoryScores: [50, 100] })],
    ["a category score that is not a number", payload({ categoryScores: { quantification: "50" } })],
    ["one unreadable category among good ones", payload({ categoryScores: { quantification: "50", atsCompatibility: 100 } })],
    ["an error body", { error: "resume_text_required" }],
  ])("refuses %s", (_name, raw) => {
    // A half-read reply would put a number on screen that no rule produced.
    expect(parseCountedScore(raw)).toBeNull();
  });

  it("keeps the score when the reasons or the checks are missing", () => {
    const counted = parseCountedScore(payload({ categoryRationales: undefined, scoreChecks: undefined }));
    expect(counted?.overallScore).toBe(78);
    expect(counted?.categoryRationales).toEqual({});
    expect(counted?.scoreChecks).toEqual([]);
  });

  it("leaves out a check it cannot read and keeps the rest", () => {
    const checks = scoreChecksFrom([check(), { id: "broken" }, null, check({ id: "phone", score: "0" }), check({ id: "link", passed: "no" })]);
    expect(checks.map((c) => c.id)).toEqual(["metrics"]);
  });

  it("reads a check with no counts and no examples", () => {
    const [c] = scoreChecksFrom([check({ found: null, total: undefined, target: null, examples: undefined, detail: undefined })]);
    expect(c).toMatchObject({ found: null, total: null, target: null, examples: [], detail: "" });
  });
});

describe("asking the API", () => {
  it("sends the text and nothing else, to the recount", async () => {
    apiResponse.mockReturnValue({ body: payload() });
    const counted = await fetchCountedScore("Ada Example\n• Built a dashboard");
    expect(counted.overallScore).toBe(78);
    expect(sent).toHaveLength(1);
    expect(sent[0].path).toBe("/api/analyze-recount");
    expect(sent[0].init?.method).toBe("POST");
    expect(JSON.parse(String(sent[0].init?.body))).toEqual({ resume_text: "Ada Example\n• Built a dashboard" });
  });

  it("raises when the endpoint is not there, so the caller can fall back", async () => {
    apiResponse.mockReturnValue({ ok: false, status: 404, body: { detail: "Not Found" } });
    await expect(fetchCountedScore("text")).rejects.toThrow(/404/);
  });

  it("raises on a 200 that is not a score", async () => {
    apiResponse.mockReturnValue({ body: { ok: true } });
    await expect(fetchCountedScore("text")).rejects.toThrow();
  });
});

describe("putting it on a result", () => {
  const result = {
    overallScore: 61,
    categoryScores: { quantification: 55, atsCompatibility: 80, jobMatch: 42, readability: 70 },
    categoryRationales: {
      quantification: "The model's view.",
      jobMatch: "Covers 5 of 12 requirements.",
      readability: "Reads well.",
    },
    summary: "A model wrote this.",
    bulletAnalysis: [{ originalBullet: "x" }],
    extractedText: "the text",
  };
  const counted = parseCountedScore(payload()) as CountedScore;

  it("replaces the overall score and every category that was counted", () => {
    const out = withCountedScore(result, counted);
    expect(out.overallScore).toBe(78);
    expect(out.categoryScores.quantification).toBe(50);
    expect(out.categoryScores.atsCompatibility).toBe(100);
    expect(out.categoryRationales?.quantification).toBe("2 of 5 bullets state a measurable result. Aim for 4.");
  });

  it("leaves the job match and its reason as they were", () => {
    const out = withCountedScore(result, counted);
    expect(out.categoryScores.jobMatch).toBe(42);
    expect(out.categoryRationales?.jobMatch).toBe("Covers 5 of 12 requirements.");
  });

  it("keeps a category the reply did not count", () => {
    const out = withCountedScore(result, counted);
    expect(out.categoryScores.readability).toBe(70);
    expect(out.categoryRationales?.readability).toBe("Reads well.");
  });

  it("drops an old reason for a category that now has a counted score and no counted reason", () => {
    // atsCompatibility was counted (100) and the reply carries no sentence for
    // it. The model's old sentence about the old number must not sit beside it.
    const out = withCountedScore(
      { ...result, categoryRationales: { ...result.categoryRationales, atsCompatibility: "Missing a phone number." } },
      counted,
    );
    expect(out.categoryRationales?.atsCompatibility).toBeUndefined();
  });

  it("marks the result as counted and attaches the checks", () => {
    const out = withCountedScore(result, counted) as typeof result & { scoreMethod?: string; scoreChecks?: unknown[] };
    expect(out.scoreMethod).toBe(COUNTED_SCORE_METHOD);
    expect(out.scoreChecks).toHaveLength(2);
    expect(isCountedResult(out)).toBe(true);
  });

  it("touches nothing else, and not the result it was given", () => {
    const before = JSON.parse(JSON.stringify(result));
    const out = withCountedScore(result, counted);
    expect(out.summary).toBe("A model wrote this.");
    expect(out.bulletAnalysis).toBe(result.bulletAnalysis);
    expect(out.extractedText).toBe("the text");
    expect(result).toEqual(before);
  });
});

describe("which results were counted", () => {
  it.each([
    [{ scoreMethod: "checks_v1" }, true],
    [{ scoreMethod: "checks_v0" }, false],
    [{ scoreMethod: "model" }, false],
    [{}, false],
    [null, false],
    [undefined, false],
  ])("%j -> %s", (result, expected) => {
    expect(isCountedResult(result)).toBe(expected);
  });
});

describe("the checks behind a category", () => {
  const result = { scoreChecks: payload().scoreChecks };

  it("returns that category's checks only", () => {
    expect(checksForCategory(result, "quantification").map((c) => c.id)).toEqual(["metrics"]);
    expect(checksForCategory(result, "atsCompatibility").map((c) => c.id)).toEqual(["email"]);
    expect(checksForCategory(result, "readability")).toEqual([]);
  });

  it("a failing check is something to act on; a passing one is not", () => {
    expect(categoryHasFailingCheck(result, "quantification")).toBe(true);
    expect(categoryHasFailingCheck(result, "atsCompatibility")).toBe(false);
    expect(categoryHasFailingCheck(result, "readability")).toBe(false);
  });

  it("a scan from before scores were counted has none", () => {
    expect(checksForCategory({}, "quantification")).toEqual([]);
    expect(checksForCategory(null, "quantification")).toEqual([]);
    expect(categoryHasFailingCheck({ scoreChecks: "junk" }, "quantification")).toBe(false);
  });
});

describe("which checks a category's panel lists", () => {
  const scan = { scoreChecks: payload().scoreChecks };
  const edited = parseCountedScore(payload({
    overallScore: 84,
    categoryScores: { quantification: 75, atsCompatibility: 100 },
    scoreChecks: [
      check({ score: 75, found: 3, detail: "3 of 5 bullets state a measurable result. Aim for 4.", examples: [] }),
      check({ id: "email", category: "atsCompatibility", label: "Email address", passed: true, score: 100, examples: [] }),
    ],
  })) as CountedScore;

  it("the scan's own checks when nothing has been recounted", () => {
    const shown = checksToShow(scan, null, "quantification");
    expect(shown.withEdits).toBe(false);
    expect(shown.score).toBeNull();
    expect(shown.checks[0].detail).toBe("2 of 5 bullets state a measurable result. Aim for 4.");
  });

  it("the edited text's checks and that category's score once the recount is in hand", () => {
    const shown = checksToShow(scan, edited, "quantification");
    expect(shown.withEdits).toBe(true);
    expect(shown.score).toBe(75);
    expect(shown.checks.map((c) => c.detail)).toEqual(["3 of 5 bullets state a measurable result. Aim for 4."]);
    // The line that was fixed is no longer listed.
    expect(shown.checks[0].examples).toEqual([]);
  });

  it("only that category's checks, from the edited text too", () => {
    expect(checksToShow(scan, edited, "atsCompatibility").checks.map((c) => c.id)).toEqual(["email"]);
  });

  it("a scan from before scores were counted gets a panel as soon as its edits are counted", () => {
    const shown = checksToShow({}, edited, "quantification");
    expect(shown.withEdits).toBe(true);
    expect(shown.checks).toHaveLength(1);
  });

  it("falls back to the scan's checks for a category the recount says nothing about", () => {
    const partial = { ...edited, scoreChecks: edited.scoreChecks.filter((c) => c.category !== "quantification") };
    const shown = checksToShow(scan, partial, "quantification");
    expect(shown.withEdits).toBe(false);
    expect(shown.score).toBeNull();
    expect(shown.checks[0].found).toBe(2);
  });

  it("shows no second score when the recount has none for the category", () => {
    const noScore = { ...edited, categoryScores: { atsCompatibility: 100 } };
    const shown = checksToShow(scan, noScore, "quantification");
    expect(shown.withEdits).toBe(true);
    expect(shown.score).toBeNull();
  });
});


describe("a résumé the checks could not count", () => {
  it("says the score is the model's reading when the résumé is not in English", () => {
    const note = scoreNotCountedNote({ scoreNotCounted: "language" });
    expect(note).toMatch(/isn't in English/);
    expect(note).toMatch(/can vary between scans/);
  });

  it("says nothing for a counted result", () => {
    expect(scoreNotCountedNote({})).toBeNull();
    expect(scoreNotCountedNote({ scoreNotCounted: "" })).toBeNull();
    expect(scoreNotCountedNote({ scoreNotCounted: null })).toBeNull();
    expect(scoreNotCountedNote(null)).toBeNull();
  });

  it("still says the score can vary for a reason this build does not know", () => {
    const note = scoreNotCountedNote({ scoreNotCounted: "something_new" });
    expect(note).toMatch(/can vary between scans/);
    expect(note).not.toMatch(/English/);
  });

  it("is not fooled by a value that is not a reason", () => {
    expect(scoreNotCountedNote({ scoreNotCounted: true })).toBeNull();
    expect(scoreNotCountedNote({ scoreNotCounted: 1 })).toBeNull();
  });
});

describe("how many lines are left to fix", () => {
  it("reads the count the API sends with a score", () => {
    expect(toFixFrom({ lines: 9, numbers: 3 })).toEqual({ lines: 9, numbers: 3 });
    expect(toFixFrom({ lines: 0, numbers: 0 })).toEqual({ lines: 0, numbers: 0 });
  });

  it("is not a count unless both numbers are there and neither is negative", () => {
    for (const raw of [null, undefined, "9", 9, [], {}, { lines: 9 }, { numbers: 3 }, { lines: "9", numbers: 3 }, { lines: -1, numbers: 0 }, { lines: 2, numbers: -3 }, { lines: Number.NaN, numbers: 1 }]) {
      expect(toFixFrom(raw), JSON.stringify(raw)).toBeNull();
    }
  });

  it("comes with a parsed score, and is null when the API sent none", () => {
    expect(parseCountedScore(payload({ toFix: { lines: 4, numbers: 1 } }))?.toFix).toEqual({ lines: 4, numbers: 1 });
    expect(parseCountedScore(payload())?.toFix).toBeNull();
    // A count that does not parse does not cost the score.
    expect(parseCountedScore(payload({ toFix: { lines: "many" } }))?.overallScore).toBe(78);
    expect(parseCountedScore(payload({ toFix: { lines: "many" } }))?.toFix).toBeNull();
  });

  it("a result takes the count of the text its score was counted from", () => {
    const scan = { overallScore: 61, categoryScores: { quantification: 55 }, toFix: { lines: 9, numbers: 0 } };
    const edited = parseCountedScore(payload({ toFix: { lines: 2, numbers: 5 } })) as CountedScore;
    expect(withCountedScore(scan, edited).toFix).toEqual({ lines: 2, numbers: 5 });
  });

  it("a recount with no count does not leave the scan's count beside the new numbers", () => {
    const scan = { overallScore: 61, categoryScores: { quantification: 55 }, toFix: { lines: 9, numbers: 0 } };
    const edited = parseCountedScore(payload()) as CountedScore;
    expect(withCountedScore(scan, edited).toFix).toBeNull();
  });
});
