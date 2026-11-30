import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * AnalyzeResume is thousands of lines and no unit test mounts it, so the lines
 * that connect the counted score to the screen are pinned in source. Each of
 * these was a way for the change to be half-made: the button gone but the
 * model re-read still wired, the chip exact but the save storing a guess, a
 * failing check with nowhere to show.
 */
function strip(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}
const read = (...parts: string[]) => strip(readFileSync(join(__dirname, "..", "..", ...parts), "utf8"));

const analyze = read("components", "AnalyzeResume.tsx");
const panel = read("components", "AnnotatedResumePanel.tsx");
const pane = read("components", "AnalyzePreviewPane.tsx");

describe("there is no model re-read left on the Analyze screen", () => {
  it("nothing on the Analyze screen calls the rescore endpoint", () => {
    for (const src of [analyze, panel, pane]) {
      expect(src).not.toContain("analyze-rescore");
    }
  });

  it("there is no Update score button and no handler for one", () => {
    for (const src of [analyze, panel, pane]) {
      expect(src).not.toMatch(/Update score/);
      expect(src).not.toMatch(/\bonRescore\b|\bhandleRescore\b|\brescoring\b/);
    }
  });
});

describe("the chip is the counted score of the edited text", () => {
  it("counts the text a save would store: the same patch, from the same fields", () => {
    const memo = analyze.slice(analyze.indexOf("const editedText = useMemo"), analyze.indexOf("const liveScore ="));
    expect(memo).toContain("patchAppliedEditsIntoResume({");
    for (const field of ["extractedText:", "structuredResume:", "analysisBullets:", "lineOverrides:", "summaryOverride", "hiddenBulletTexts:"]) {
      expect(memo).toContain(field);
    }
    expect(memo).toMatch(/patch\.appliedCount > 0 \? patch\.patchedText : null/);
  });

  it("uses the scan's own score as the first number only when that score was counted", () => {
    const call = analyze.slice(analyze.indexOf("useCountedScoreForEdits({"), analyze.indexOf("const fallbackEstimate"));
    expect(call).toMatch(/knownBaseScore:\s*result && isCountedResult\(result\) \? result\.overallScore : null/);
    expect(call).toContain("editedText,");
  });

  it("shows the estimate only when the count could not be reached, and nothing while it is being counted", () => {
    const memo = analyze.slice(analyze.indexOf("const scoreEstimate = useMemo"), analyze.indexOf("const startEditFlow"));
    expect(memo).toMatch(/if \(liveScore\.status === "ready"\)/);
    expect(memo).toMatch(/exact: true/);
    expect(memo).toMatch(/if \(liveScore\.status === "unavailable"\) return fallbackEstimate;\s*return null;/);
  });
});

describe("a save stores the counted score of the saved text", () => {
  const save = analyze.slice(analyze.indexOf("const edited: AnalysisResult = {"), analyze.indexOf("versionSavedRef.current = true"));

  it("counts exactly the text being saved", () => {
    expect(save).toContain("await countedScoreOrNull(patch.patchedText)");
    expect(save).toContain("withCountedScore(edited, counted)");
  });

  it("marks the row as counted, or as an estimate when the count could not be had", () => {
    expect(save).toMatch(/scoreSource:\s*counted \? COUNTED_SCORE_SOURCE : "estimate"/);
  });

  it("falls back to the projection, never to the number on the chip", () => {
    // The chip may be one edit behind; the save counts for itself.
    expect(save).toContain("fallbackEstimate?.projected");
    expect(save).not.toContain("scoreEstimate");
    expect(save).not.toContain("liveScore");
  });
});

describe("a failing check is something to act on", () => {
  it("keeps a low category under Top fixes when a check fails, with or without a flagged bullet", () => {
    const fn = analyze.slice(analyze.indexOf("const categoryHasActionableContent ="), analyze.indexOf("const topFixCategories"));
    expect(fn).toContain("if (categoryHasFailingCheck(scored, key)) return true;");
  });

  it("draws the checks on the category panel when the score was counted", () => {
    expect(analyze).toContain("checksToShow(result, liveCounted, activeCategory)");
    expect(analyze).toMatch(/activeCategoryChecks\.length > 0 \?/);
    expect(analyze).toContain("<CategoryChecks checks={activeCategoryChecks} />");
  });
});

describe("the panel follows the edits", () => {
  it("lists the edited text's checks once its recount is ready, and only then", () => {
    expect(analyze).toMatch(/const liveCounted = liveScore\.status === "ready" \? liveScore\.counted : null;/);
  });

  it("says the list is for the edited text", () => {
    expect(analyze).toContain('activeCategoryCounted.withEdits ? "What was counted, with your edits" : "What was counted"');
  });

  it("the tile shows the category's score with the edits in it, and what it was", () => {
    expect(analyze).toMatch(/const tileScore = activeCategoryCounted\.withEdits && activeCategoryCounted\.score !== null\s*\? activeCategoryCounted\.score\s*: activeCategoryScore;/);
    expect(analyze).toContain("{tileScore ?? \"–\"}");
    expect(analyze).toContain("was {tileScoreWas}");
    // "was" is only said when the number actually changed.
    expect(analyze).toMatch(/activeCategoryCounted\.score !== activeCategoryScore\s*\? activeCategoryScore\s*: null;/);
  });

  it("a résumé the checks could not count says so under the score, ahead of the other two lines", () => {
    const sidebar = read("components", "analyze", "AnalyzeSidebar.tsx");
    expect(sidebar).toContain("const notCountedNote = scoreNotCountedNote(result);");
    expect(sidebar).toMatch(/\{notCountedNote \? \([\s\S]*?\) : progress \? \(/);
  });

  it("the checks sit under the tile and the title, at the card's full width", () => {
    // Inside the title's own column the panel was 230px wide: every sentence
    // wrapped three times and the space under the score tile sat empty.
    expect(analyze).toMatch(/<\/p>\s*<\/div>\s*<\/div>\s*\{activeCategoryChecks\.length > 0 \?/);
  });

  it("the save card no longer calls the stored score an estimate", () => {
    const plan = read("components", "analyze", "AnalyzeImprovementPlan.tsx");
    expect(plan).not.toMatch(/estimated score/i);
  });
});

describe("every score on the screen follows the edits", () => {
  it("the shown numbers are the edited text's once its recount is ready", () => {
    expect(analyze).toMatch(/const scored = useMemo\(\s*\(\) => \(result && liveCounted \? withCountedScore\(result, liveCounted\) : result\),\s*\[result, liveCounted\],\s*\);/);
  });

  it("the ring and the category list are given the shown numbers, not the scan's", () => {
    expect(analyze).toMatch(/<AnalyzeSidebarPinned\s+result=\{scored\}\s+scoreBeforeEdits=\{scoreBeforeEdits\}/);
    expect(analyze).toMatch(/<AnalyzeImprovementPlan\s+result=\{scored \?\? result\}/);
    // Both lists, Top fixes and Completed, and the order within Top fixes:
    // a category leaves Top fixes when the edits take it to 70.
    expect(analyze.match(/const s = scored\.categoryScores\[key\];/g) ?? []).toHaveLength(2);
    expect(analyze).toContain("(scored.categoryScores[a.key] ?? 100) - (scored.categoryScores[b.key] ?? 100)");
    expect(analyze).not.toMatch(/result!?\??\.categoryScores\[key\]/);
    expect(analyze).toContain("categoryHasFailingCheck(scored, key)");
  });

  it("no score drawn on the screen is read off the scan once edits are counted", () => {
    // The scan's own overall score is read in exactly two places, and neither
    // draws it: the first number of the recount, and the fallback estimate.
    // A new place that draws `result.overallScore` would sit at the old
    // number while the chip beside it shows the new one.
    expect(analyze.match(/result\.overallScore/g) ?? []).toHaveLength(2);
    expect(analyze).toContain("knownBaseScore: result && isCountedResult(result) ? result.overallScore : null");
    // The scan's category scores: the fallback estimate, a does-it-exist
    // check, the tile's "was", and the model explanation. None is the list.
    expect(analyze.match(/result\.categoryScores/g) ?? []).toHaveLength(4);
  });

  it("says what the score was only when the edits moved it", () => {
    expect(analyze).toMatch(/const scoreBeforeEdits = liveScore\.status === "ready" && liveScore\.after !== liveScore\.before\s*\? liveScore\.before\s*: null;/);
  });
});

describe("history knows how each score was produced", () => {
  const supabase = read("lib", "supabase.ts");

  it("the history list reads the method off each row", () => {
    expect(supabase).toContain("score_method:result->>scoreMethod");
  });

  it("a saved edit is stored with the provenance the caller gave it, an estimate unless told otherwise", () => {
    const fn = supabase.slice(supabase.indexOf("export async function createAnalysisVersion"), supabase.indexOf("export async function deleteAnalysis"));
    expect(fn).toContain('const scoreSource = opts?.scoreSource ?? "estimate";');
    expect(fn).toContain("score_source: scoreSource,");
    expect(fn).not.toContain('score_source: "estimate"');
  });

  it("a scan just made carries its method into the list before it is reloaded", () => {
    const record = analyze.slice(analyze.indexOf("const optimistic: AnalyzeRecord = {"), analyze.indexOf("setAzHistory(prev => [optimistic"));
    expect(record).toContain("scoreMethod: res.scoreMethod ?? null");
  });

  it("the sidebar tells the standing line how the score on screen was counted", () => {
    const sidebar = read("components", "analyze", "AnalyzeSidebar.tsx");
    expect(sidebar).toContain("<ScoreStandingLine score={result.overallScore} method={result.scoreMethod} />");
  });

  it("Home passes the method along with each score", () => {
    const home = read("components", "HomeDashboard.tsx");
    expect(home).toMatch(/scoreMethod: i\.kind === "analyzed" \? i\.analysis\.scoreMethod \?\? null : null/);
  });
});
