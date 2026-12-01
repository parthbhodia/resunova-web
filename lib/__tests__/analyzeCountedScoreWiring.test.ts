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

describe("Fix all lines is wired to the text and the count on screen", () => {
  const plan = read("components", "analyze", "AnalyzeImprovementPlan.tsx");
  const run = analyze.slice(analyze.indexOf("const fixEveryLine = useCallback"), analyze.indexOf("const blankLines ="));

  it("the card is given the count of the text on screen: the edited text's once counted, else the scan's", () => {
    const pick = analyze.slice(analyze.indexOf("const toFix: ToFix | null ="), analyze.indexOf("type FixRun ="));
    expect(pick).toMatch(/const toFix: ToFix \| null = liveCounted\s*\? liveCounted\.toFix\s*: scanToFix \?\?/);
    expect(analyze.match(/linesToFix=\{toFix \? toFix\.lines : null\}/g)).toHaveLength(2);
  });

  it("an older scan's count is used only for the analysis it was counted for", () => {
    expect(analyze).toMatch(/countedForOldScan && countedForOldScan\.id === activeEditDraftId \? countedForOldScan\.toFix : null/);
  });

  it("sends the résumé as it stands, applied edits included", () => {
    expect(run).toContain("patchAppliedEditsIntoResume({");
    for (const field of ["extractedText:", "structuredResume:", "analysisBullets:", "lineOverrides:", "summaryOverride:", "hiddenBulletTexts:"]) {
      expect(run, field).toContain(field);
    }
    expect(run).toMatch(/const text = patch\.appliedCount > 0 \? patch\.patchedText : before\.extractedText;/);
    expect(run).toMatch(/await fetchLineFixes\(text\)/);
  });

  it("drops the fixes when the résumé on screen is no longer the one they were written for", () => {
    const other = run.slice(run.indexOf("if (st.extractedText !== before.extractedText) {"), run.indexOf("st.lineOverrides !== before.lineOverrides"));
    expect(other).toContain('status: "idle"');
    expect(other).toMatch(/return;\s*\}/);
    expect(run).toMatch(/st\.lineOverrides !== before\.lineOverrides \|\|\s*st\.summaryOverride !== before\.summaryOverride \|\|\s*st\.hiddenPaths !== before\.hiddenPaths/);
    // Both checks come before anything is placed.
    expect(run.indexOf("st.hiddenPaths !== before.hiddenPaths")).toBeLessThan(run.indexOf("planLineFixes({"));
  });

  it("adds a line the scan never listed to the store and to the result together, keeping the edits", () => {
    const add = run.slice(run.indexOf("if (plan.added.length > 0)"), run.indexOf("st.applyLineFixes(plan.overrides, plan.estimated)"));
    expect(add).toContain("keepEditsOnResultChangeRef.current = true;");
    expect(add).toContain("st.appendAnalysisBullets(plan.added);");
    expect(add).toMatch(/bulletAnalysis: \[\.\.\.\(prev\.bulletAnalysis \?\? \[\]\), \.\.\.plan\.added\]/);
    expect(add.indexOf("keepEditsOnResultChangeRef.current = true;")).toBeLessThan(add.indexOf("setResult("));
  });

  it("a result that only gained those lines is not hydrated again and no saved draft is restored over it", () => {
    const hydrate = analyze.slice(analyze.indexOf("const keepEditsOnResultChangeRef = useRef(false);"), analyze.indexOf("const restored = restoreEdits(activeEditDraftId);"));
    expect(hydrate).toMatch(/if \(keepEditsOnResultChangeRef\.current\) return;\s*useResumeAnalyzeStore\.getState\(\)\.hydrateFromAnalysis\(/);
    expect(hydrate).toMatch(/if \(keepEditsOnResultChangeRef\.current\) \{\s*keepEditsOnResultChangeRef\.current = false;\s*return;\s*\}/);
  });

  it("says what the run did from what was placed, and keeps the lines it could not fix", () => {
    expect(run).toMatch(/fixed: Object\.keys\(plan\.overrides\)\.length \+ \(fixed\.summary \? 1 : 0\),\s*refused: fixed\.unfixed,/);
  });

  it("a failure is said, and a person with no account is asked to sign in", () => {
    expect(run).toMatch(/if \(kind === "sign_in"\) openSignIn\(/);
    expect(run).toMatch(/status: "error", message: lineFixFailureMessage\(kind\)/);
  });

  it("the card shows the last run only for the analysis it ran on, and a refused line only while it is still in the text", () => {
    const forCard = analyze.slice(analyze.indexOf("const fixRunForCard = useMemo"), analyze.indexOf("const showBulletInResume ="));
    expect(forCard).toMatch(/if \(fixRun\.forId !== activeEditDraftId\) return \{ status: "idle" \};/);
    expect(forCard).toMatch(/refused: refusedStillInText\(state\.refused, editedText \?\? storeExtractedText\)/);
    expect(analyze).toMatch(/run=\{fixRunForCard\}/);
  });

  it("a typed number goes into the line's blank as the person's own edit", () => {
    const fill = analyze.slice(analyze.indexOf("const fillBlankAt = useCallback"), analyze.indexOf("const fixRunForCard = useMemo"));
    expect(fill).toMatch(/const next = fillBlank\(current, value\);\s*if \(next !== current\) st\.acceptBullet\(index, next, "custom"\);/);
    expect(analyze).toMatch(/const blankLines = useMemo\(\(\) => linesWithBlanks\(previewLineOverrides\), \[previewLineOverrides\]\);/);
  });

  it("the figures a rewrite wrote are kept with the fixes, and listed from the lines as they stand", () => {
    // Placed with the fix that wrote them, in the same call.
    expect(run).toMatch(/st\.applyLineFixes\(plan\.overrides, plan\.estimated\);/);
    expect(run.split("st.applyLineFixes(").length - 1).toBe(1);
    expect(analyze).toMatch(/const estimatedFigures = useResumeAnalyzeStore\(\(s\) => s\.estimatedFigures\);/);
    expect(analyze).toMatch(/const checkLines = useMemo\(\s*\(\) => linesToCheck\(previewLineOverrides, estimatedFigures\),\s*\[previewLineOverrides, estimatedFigures\],\s*\);/);
    // Both placements of the results get the list and both ways to act on it.
    expect(analyze.match(/checks=\{checkLines\}/g)).toHaveLength(2);
    expect(analyze.match(/onCorrect=\{correctFigureAt\}/g)).toHaveLength(2);
    expect(analyze.match(/onConfirm=\{confirmFigures\}/g)).toHaveLength(2);
  });

  it("a number typed over an estimate goes into the line as the person's own edit and leaves the list", () => {
    const correct = analyze.slice(analyze.indexOf("const correctFigureAt = useCallback"), analyze.indexOf("const confirmFigures = useCallback"));
    expect(correct).toMatch(/const next = replaceFigure\(current, figure, value\);\s*if \(next === current\) return;\s*st\.acceptBullet\(index, next, "custom"\);/);
    expect(correct).toMatch(/st\.confirmEstimates\(index, figure\);/);
    const confirm = analyze.slice(analyze.indexOf("const confirmFigures = useCallback"), analyze.indexOf("const fixRunForCard = useMemo"));
    expect(confirm).toMatch(/for \(const index of lines\) st\.confirmEstimates\(index, figure\);/);
    // Saying a figure is right is not an edit to the résumé.
    expect(confirm).not.toMatch(/acceptBullet|setLineOverride|applyLineFixes/);
  });

  it("an estimate is asked for only by code that lists it", () => {
    // The API writes a figure where a line has none only when asked, because
    // the asker has to show the person which figures those are. This is the
    // one place that asks, and it reads `estimated` in the same module.
    const lib = read("lib", "lineFixes.ts");
    expect(lib).toMatch(/export const FIX_NUMBERS: "estimate" \| "placeholder" = "estimate";/);
    expect(lib).toMatch(/body: JSON\.stringify\(\{ resume_text: text, numbers: FIX_NUMBERS \}\)/);
    expect(lib).toMatch(/estimated: figures\(r\.estimated\)/);
    expect(lib).toMatch(/if \(fix\.estimated\.length > 0\) estimated\[index\] = fix\.estimated;/);
  });

  it("on a narrow screen the button is under the score bar and the results below it, and the plan's card is not rendered", () => {
    // At this width the plan's column is not shown. A second copy hidden with
    // CSS would leave two of the same button in the page.
    expect(analyze).toMatch(/const narrowScreen = useMediaQuery\("\(max-width: 1024px\)"\);/);
    // The same width the screen's own styles switch on.
    expect(analyze).toMatch(/@media \(max-width: 1024px\) \{\s*\.az-mobile-sticky-head \{/);
    expect(analyze).toMatch(/fixEverything=\{\s*narrowScreen \? null : \(\s*<FixEverythingCard/);
    const head = analyze.slice(analyze.indexOf('<div className="az-mobile-sticky-head">'), analyze.indexOf("{/* Pre-result upload state */}"));
    expect(head).toMatch(/\{narrowScreen \? \(\s*<FixLinesBar linesToFix=\{toFix \? toFix\.lines : null\} run=\{fixRunForCard\} onFix=\{fixEveryLine\} \/>\s*\) : null\}/);
    // The button comes before the details that open under the bar.
    expect(head.indexOf("<FixLinesBar")).toBeLessThan(head.indexOf("{mobileHeadExpanded && ("));
    expect(head).toMatch(/\{narrowScreen && result && hasFixResults\(fixRunForCard, blankLines, checkLines\) \? \(/);
    expect(head).toMatch(/<FixResults\s+run=\{fixRunForCard\}\s+blanks=\{blankLines\}\s+onFill=\{fillBlankAt\}\s+onShow=\{showBulletInResume\}\s+checks=\{checkLines\}\s+onCorrect=\{correctFigureAt\}\s+onConfirm=\{confirmFigures\}\s+touch\s+\/>/);
    // In this width's column layout the bar has order 1; the results follow it.
    expect(head).toMatch(/className="az-mobile-fix-results" style=\{\{ order: 1,/);
    expect(analyze.split("<FixEverythingCard").length - 1).toBe(1);
    expect(analyze.split("<FixLinesBar").length - 1).toBe(1);
    expect(analyze.split("<FixResults").length - 1).toBe(1);
  });

  it("the plan renders the card first, above the job prompt and the save card", () => {
    // The job prompt shown after a first scan is taller than the screen. With
    // the card under it, a person looking at a 68 saw no way to raise it.
    const at = plan.indexOf("{fixEverything}");
    expect(at).toBeGreaterThan(-1);
    expect(plan.split("{fixEverything}").length - 1).toBe(1);
    expect(at).toBeLessThan(plan.indexOf("<JobSearchActivationWidget"));
    expect(at).toBeLessThan(plan.indexOf("Save a version"));
  });
});

describe("a rewrite filed under two lists says so on its card", () => {
  it("the flagged-line card is told which other list the same rewrite clears", () => {
    expect(analyze).toContain("alsoFixesNote(categoriesSharingRewrite(bullet, activeCategory, rawCategoryRewrite))");
    expect(analyze).toContain("suggestionNote={suggestionNote || undefined}");
  });

  it("not once the person has typed their own text over it", () => {
    const note = analyze.slice(analyze.indexOf("const suggestionNote = ["), analyze.indexOf("const isFirstFlaggedCard"));
    expect(note).toContain("rewriteEdits[safeIdx] === undefined");
  });

  it("and the note about example numbers is still there beside it", () => {
    const note = analyze.slice(analyze.indexOf("const suggestionNote = ["), analyze.indexOf("const isFirstFlaggedCard"));
    expect(note).toContain('hasReferenceFigures ? "Figures below are examples. Swap in your real numbers." : ""');
    expect(note).toContain('.filter(Boolean).join(" ")');
  });
});
