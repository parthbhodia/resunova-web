/**
 * A checked rewrite for every line that loses points, on the web.
 *
 * Held here: a reply that is not a result is a failure and never "nothing to
 * fix"; each kind of refusal has its own name so the person is told the right
 * thing; a fix lands on the line it was written for; and a blank keeps its
 * unit when the person types their number into it.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ADDED_BULLET_SCORE,
  CHECK_ISSUE_LABEL,
  LineFixError,
  MAX_LINES_PER_REQUEST,
  fetchLineFixes,
  fillBlank,
  firstBlank,
  fixButtonLabel,
  fixOutcomeLine,
  needsLine,
  refusedStillInText,
  isUsableNumber,
  lineFixFailureMessage,
  linesWithBlanks,
  parseLineFixes,
  planLineFixes,
  type LineFix,
} from "@/lib/lineFixes";

const apiResponse = vi.fn();
const sent: Array<{ path: string; init: RequestInit | undefined }> = [];

vi.mock("@/lib/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/apiClient")>()),
  apiFetch: (path: string, init?: RequestInit) => {
    sent.push({ path, init });
    const r = apiResponse();
    if (r.throws) return Promise.reject(new Error("network"));
    return Promise.resolve({
      ok: r.status === undefined || (r.status >= 200 && r.status < 300),
      status: r.status ?? 200,
      json: () => (r.badJson ? Promise.reject(new Error("not json")) : Promise.resolve(r.body)),
    });
  },
}));

const fix = (over: Partial<LineFix> = {}): LineFix => ({
  original: "Responsible for the weekly delivery report",
  improved: "Produced the weekly delivery report used by [N] regional managers.",
  checks: ["metrics", "action_leads", "duty_phrases"],
  category: "quantification",
  issueCategories: ["quantification", "achievementQuality"],
  ...over,
});

const body = (over: Record<string, unknown> = {}) => ({
  numbers: "placeholder",
  fixes: [fix()],
  summary: null,
  unfixed: [],
  notAttempted: 0,
  before: { overallScore: 66 },
  after: { overallScore: 91 },
  ...over,
});

beforeEach(() => {
  apiResponse.mockReset();
  sent.length = 0;
});

describe("reading the response", () => {
  it("reads the fixes, the summary and what could not be fixed", () => {
    const parsed = parseLineFixes(body({
      summary: { original: "I am an analyst.", improved: "Operations analyst.", checks: ["pronouns"] },
      unfixed: [{ original: "Vital signs", checks: ["metrics"], reason: "no rewrite was returned" }],
      notAttempted: 2,
    }));
    expect(parsed?.fixes).toEqual([fix()]);
    expect(parsed?.summary).toEqual({ original: "I am an analyst.", improved: "Operations analyst.", checks: ["pronouns"] });
    expect(parsed?.unfixed).toEqual([{ original: "Vital signs", checks: ["metrics"], reason: "no rewrite was returned" }]);
    expect(parsed?.notAttempted).toBe(2);
  });

  it.each([null, "text", 7, [], {}, { fixes: "no" }, { summary: null }])("is not a result: %j", (raw) => {
    expect(parseLineFixes(raw)).toBeNull();
  });

  it("leaves out a fix with no original, no rewrite or no category, and keeps the rest", () => {
    const parsed = parseLineFixes(body({
      fixes: [
        fix(),
        { ...fix(), original: "  " },
        { ...fix(), improved: "" },
        { original: "A line", improved: "Built [N] things.", checks: [], issueCategories: [] },
        "nonsense",
      ],
    }));
    expect(parsed?.fixes).toEqual([fix()]);
  });

  it("files a fix under its first issue category when it names no category", () => {
    const parsed = parseLineFixes(body({ fixes: [{ ...fix(), category: undefined }] }));
    expect(parsed?.fixes[0].category).toBe("quantification");
  });

  it("an empty list of fixes is a result: the résumé had nothing a rewrite could fix", () => {
    expect(parseLineFixes(body({ fixes: [] }))).toEqual({ fixes: [], summary: null, unfixed: [], notAttempted: 0 });
  });
});

describe("asking for the fixes", () => {
  it("sends the text and returns the result", async () => {
    apiResponse.mockReturnValue({ body: body() });
    const result = await fetchLineFixes("the résumé text");
    expect(sent).toHaveLength(1);
    expect(sent[0].path).toBe("/api/analyze-fix-lines");
    expect(sent[0].init?.method).toBe("POST");
    expect(JSON.parse(String(sent[0].init?.body))).toEqual({ resume_text: "the résumé text" });
    expect(result.fixes).toEqual([fix()]);
  });

  it.each([
    [{ status: 401, body: { remedy: "sign_in" } }, "sign_in"],
    [{ status: 401, body: {} }, "sign_in"],
    [{ status: 429, body: { error: "rate_limited" } }, "rate_limited"],
    [{ status: 422, body: { error: "not_counted" } }, "not_counted"],
    [{ status: 503, body: { error: "model_unavailable" } }, "unavailable"],
    [{ status: 500, body: {} }, "unavailable"],
    // A failed request is a failure whatever its body looks like.
    [{ status: 500, body: { fixes: [], summary: null, unfixed: [], notAttempted: 0 } }, "unavailable"],
    [{ status: 502, body: { fixes: [{ original: "A line", improved: "A better line", checks: [], category: "quantification", issueCategories: ["quantification"] }] } }, "unavailable"],
    [{ status: 404, body: {} }, "unavailable"],
    [{ throws: true }, "unavailable"],
    [{ status: 200, body: { nothing: true } }, "unavailable"],
    [{ status: 200, badJson: true }, "unavailable"],
  ])("%j is reported as %s", async (reply, kind) => {
    apiResponse.mockReturnValue(reply);
    const error = await fetchLineFixes("text").then(() => null, (e: unknown) => e);
    expect(error).toBeInstanceOf(LineFixError);
    expect((error as LineFixError).kind).toBe(kind);
  });

  it("says something different for each kind of failure", () => {
    const said = (["sign_in", "rate_limited", "not_counted", "unavailable"] as const).map(lineFixFailureMessage);
    expect(new Set(said).size).toBe(4);
    expect(lineFixFailureMessage("unavailable")).toBe("We couldn't write the fixes just now. Try again.");
    expect(lineFixFailureMessage("sign_in")).toMatch(/Sign in/);
  });
});

describe("where a fix lands", () => {
  const bullets = [
    { originalBullet: "Responsible for the weekly delivery report" },
    { originalBullet: "Helped rebuild the SQL pipeline" },
  ];

  it("a bullet the scan listed keeps its place", () => {
    const plan = planLineFixes({ analysisBullets: bullets, lineOverrides: {}, fixes: [fix()] });
    expect(plan.overrides).toEqual({ 0: fix().improved });
    expect(plan.added).toEqual([]);
  });

  it("is found whatever bullet mark or spacing the two texts carry", () => {
    const plan = planLineFixes({
      analysisBullets: [{ originalBullet: "•  Responsible for the weekly   delivery report" }],
      lineOverrides: {},
      fixes: [fix()],
    });
    expect(plan.overrides).toEqual({ 0: fix().improved });
  });

  it("a line the scan never listed is added after the others, with its fix", () => {
    const other = fix({
      original: "Scheduled inbound freight",
      improved: "Scheduled inbound freight for [N] warehouses.",
      checks: ["metrics"],
      category: "quantification",
      issueCategories: ["quantification"],
    });
    const plan = planLineFixes({ analysisBullets: bullets, lineOverrides: {}, fixes: [fix(), other] });
    expect(plan.overrides).toEqual({ 0: fix().improved, 2: other.improved });
    expect(plan.added).toEqual([{
      originalBullet: "Scheduled inbound freight",
      improvedBullet: "Scheduled inbound freight for [N] warehouses.",
      score: ADDED_BULLET_SCORE,
      issues: ["No measurable result"],
      primaryCategory: "quantification",
      issueCategories: ["quantification"],
      categoryRewrites: { quantification: "Scheduled inbound freight for [N] warehouses." },
    }]);
  });

  it("two added lines take the next two places, in the order they came", () => {
    const a = fix({ original: "Line A", improved: "Built [N] of A for the west region team." });
    const b = fix({ original: "Line B", improved: "Led [N] of B for the west region team." });
    const plan = planLineFixes({ analysisBullets: bullets, lineOverrides: {}, fixes: [a, b] });
    expect(Object.keys(plan.overrides)).toEqual(["2", "3"]);
    expect(plan.added.map((x) => x.originalBullet)).toEqual(["Line A", "Line B"]);
  });

  it("a fix for a line showing an applied edit replaces that edit", () => {
    // Bullet 1 was already rewritten; the text sent held the rewrite, so the
    // fix names the rewrite as its original.
    const shown = "Rebuilt the SQL pipeline with the data team";
    const second = fix({ original: shown, improved: "Rebuilt the SQL pipeline with the data team, cutting load time by [X%]." });
    const plan = planLineFixes({ analysisBullets: bullets, lineOverrides: { 1: shown }, fixes: [second] });
    expect(plan.overrides).toEqual({ 1: second.improved });
    expect(plan.added).toEqual([]);
  });

  it("a bullet showing an edit is not found by the text it used to have", () => {
    // The résumé no longer holds bullet 0's original, so a fix naming that
    // text is for some other line that reads the same.
    const plan = planLineFixes({
      analysisBullets: bullets,
      lineOverrides: { 0: "Produced the weekly delivery report for 6 managers." },
      fixes: [fix()],
    });
    expect(plan.overrides).toEqual({ 2: fix().improved });
    expect(plan.added).toHaveLength(1);
  });

  it("the same line fixed twice in one reply is one bullet", () => {
    const again = fix({ original: "Line A", improved: "Built [N] of A for the west region team." });
    const later = fix({ original: "Line A", improved: "Led [N] of A for the west region team." });
    const plan = planLineFixes({ analysisBullets: bullets, lineOverrides: {}, fixes: [again, later] });
    expect(plan.added).toHaveLength(1);
    expect(plan.overrides).toEqual({ 2: later.improved });
  });

  it("a fix that changes nothing is left out", () => {
    const same = fix({ improved: "• Responsible for the weekly delivery report" });
    expect(planLineFixes({ analysisBullets: bullets, lineOverrides: {}, fixes: [same] })).toEqual({ overrides: {}, added: [] });
  });

  it("names every per-line check on an added bullet's card", () => {
    for (const id of ["metrics", "action_leads", "duty_phrases", "active_voice", "pronouns", "filler", "bullet_length", "verb_variety"]) {
      expect(CHECK_ISSUE_LABEL[id]).toBeTruthy();
    }
    const plan = planLineFixes({
      analysisBullets: [],
      lineOverrides: {},
      fixes: [fix({ original: "Line A", checks: ["action_leads", "unknown_check", "bullet_length"] })],
    });
    expect(plan.added[0].issues).toEqual(["Does not open with an action", "Bullet length"]);
  });
});

describe("blanks left for the person", () => {
  it("finds the first blank and what is around it", () => {
    expect(firstBlank("Cut load time by [X%] across [N] regions.")).toEqual({
      before: "Cut load time by ",
      blank: "[X%]",
      inner: "X%",
      after: " across [N] regions.",
    });
    expect(firstBlank("Cut load time by 30%.")).toBeNull();
  });

  it.each([
    ["Cut load time by [X%].", "30", "Cut load time by 30%."],
    ["Cut load time by [X%].", "30%", "Cut load time by 30%."],
    ["Managed a budget of [$Y].", "12,000", "Managed a budget of $12,000."],
    ["Managed a budget of [$Y].", "$12k", "Managed a budget of $12k."],
    ["Saved [N hours] weekly.", "6", "Saved 6 hours weekly."],
    ["Served [N] patients per shift.", "14", "Served 14 patients per shift."],
    ["Reached [~N] users.", "400", "Reached ~400 users."],
    ["Raised conversions by [X% improvement].", "12", "Raised conversions by 12% improvement."],
    ["Trained [new hires] on the register.", "5", "Trained 5 on the register."],
  ])("%s with %s typed is %s", (line, typed, filled) => {
    expect(fillBlank(line, typed)).toBe(filled);
  });

  it("fills one blank at a time, the first", () => {
    expect(fillBlank("Cut load time by [X%] across [N] regions.", "30")).toBe("Cut load time by 30% across [N] regions.");
  });

  it("takes only something with a figure in it", () => {
    expect(isUsableNumber("several")).toBe(false);
    expect(isUsableNumber("  ")).toBe(false);
    expect(isUsableNumber("about 40")).toBe(true);
    expect(fillBlank("Served [N] patients.", "many")).toBe("Served [N] patients.");
    expect(fillBlank("Served [N] patients.", "")).toBe("Served [N] patients.");
    expect(fillBlank("Served 14 patients.", "9")).toBe("Served 14 patients.");
  });

  it("lists the applied lines that still hold a blank, in bullet order", () => {
    expect(linesWithBlanks({
      7: "Saved [N hours] weekly.",
      2: "Cut load time by 30%.",
      4: "Served [N] patients per shift.",
    })).toEqual([
      { index: 4, text: "Served [N] patients per shift." },
      { index: 7, text: "Saved [N hours] weekly." },
    ]);
    expect(linesWithBlanks({})).toEqual([]);
  });
});

describe("what the card says", () => {
  it("names the number of lines the button will send", () => {
    expect(fixButtonLabel(1)).toBe("Fix this line");
    expect(fixButtonLabel(9)).toBe("Fix all 9 lines");
    expect(fixButtonLabel(MAX_LINES_PER_REQUEST)).toBe("Fix all 30 lines");
    // More than one request can carry: the label must not promise them all.
    expect(fixButtonLabel(MAX_LINES_PER_REQUEST + 1)).toBe("Fix the first 30 lines");
  });

  it("says what happened, from the counts", () => {
    expect(fixOutcomeLine(9, 0)).toBe("Rewrote 9 lines.");
    expect(fixOutcomeLine(1, 0)).toBe("Rewrote 1 line.");
    // The refused lines are listed by name under it, so the sentence counts only what was written.
    expect(fixOutcomeLine(9, 1)).toBe("Rewrote 9 lines.");
    expect(fixOutcomeLine(0, 2)).toBe("");
    expect(fixOutcomeLine(0, 0)).toBe("No line needed a rewrite.");
  });
});

describe("a line no rewrite passed for", () => {
  it("says what the line still needs, by the checks it fails", () => {
    expect(needsLine(["metrics"])).toBe("Add a measurable result.");
    expect(needsLine(["bullet_length", "metrics"])).toBe("Keep it between 6 and 40 words; add a measurable result.");
    expect(needsLine(["summary_length"])).toBe("Keep it to 75 words.");
  });

  it("says nothing for a check it has no words for, and does not repeat itself", () => {
    expect(needsLine(["something_new"])).toBe("");
    expect(needsLine([])).toBe("");
    expect(needsLine(["metrics", "something_new", "metrics"])).toBe("Add a measurable result.");
  });

  it("every check a line can fail has words", () => {
    for (const check of [...Object.keys(CHECK_ISSUE_LABEL), "summary_length"]) {
      expect(needsLine([check]), check).not.toBe("");
    }
  });

  const unfixed = [
    { original: "Responsible for the weekly report across 9 teams and 4 regions", checks: ["bullet_length"], reason: "" },
    { original: "Helped with onboarding", checks: ["metrics", "action_leads"], reason: "" },
  ];
  const text = "Experience\n• Responsible for the weekly report across 9 teams and 4 regions\n•  Helped   with onboarding\n";

  it("lists the refused lines that are still in the résumé, whatever their bullet mark or spacing", () => {
    expect(refusedStillInText(unfixed, text)).toEqual([
      { text: "Responsible for the weekly report across 9 teams and 4 regions", needs: "Keep it between 6 and 40 words." },
      { text: "Helped with onboarding", needs: "Add a measurable result; open with an action verb." },
    ]);
  });

  it("drops a line the person has since edited", () => {
    const edited = text.replace("Helped   with onboarding", "Onboarded 12 new hires in their first week");
    expect(refusedStillInText(unfixed, edited).map((r) => r.text)).toEqual([
      "Responsible for the weekly report across 9 teams and 4 regions",
    ]);
  });

  it("lists a line once, and nothing for an empty one or an empty résumé", () => {
    expect(refusedStillInText([unfixed[1], unfixed[1]], text)).toHaveLength(1);
    expect(refusedStillInText([{ original: "   ", checks: [], reason: "" }], text)).toEqual([]);
    expect(refusedStillInText(unfixed, "")).toEqual([]);
  });
});
