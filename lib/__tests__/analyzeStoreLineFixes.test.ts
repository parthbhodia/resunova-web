/**
 * The edit store, for fixes that arrive many at a time.
 *
 * "Fix all" can add bullets the scan never listed. Held here: adding them
 * leaves every edit in place, a fix lands only on a bullet that exists, and a
 * saved draft that points past the list is dropped rather than left dangling.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { useResumeAnalyzeStore } from "@/store/resumeAnalyzeStore";

const bullet = (text: string, score = 60) => ({ originalBullet: text, score, issues: [], improvedBullet: "" });

beforeEach(() => {
  localStorage.clear();
  useResumeAnalyzeStore.getState().reset();
  useResumeAnalyzeStore.getState().hydrateFromAnalysis({
    extractedText: "• Line zero\n• Line one\n",
    bulletAnalysis: [bullet("Line zero"), bullet("Line one")],
    resumeHeader: [],
    structuredResume: null,
    bulletMap: [],
  });
});

describe("adding bullets the scan did not list", () => {
  it("appends them and says where they start", () => {
    const start = useResumeAnalyzeStore.getState().appendAnalysisBullets([bullet("Line two", 50), bullet("Line three", 50)]);
    expect(start).toBe(2);
    const st = useResumeAnalyzeStore.getState();
    expect(st.analysisBullets.map((b) => b.originalBullet)).toEqual(["Line zero", "Line one", "Line two", "Line three"]);
    expect(st.annotationByIndex[2]).toBe("weak");
    expect(st.annotationByIndex[3]).toBe("weak");
  });

  it("leaves every edit already made in place", () => {
    const store = useResumeAnalyzeStore.getState();
    store.acceptBullet(0, "Built line zero for 4 teams.", "ai");
    store.setSummaryOverride("A shorter summary.");
    store.appendAnalysisBullets([bullet("Line two", 50)]);
    const st = useResumeAnalyzeStore.getState();
    expect(st.lineOverrides).toEqual({ 0: "Built line zero for 4 teams." });
    expect(st.acceptedBullets).toEqual({ 0: "ai" });
    expect(st.summaryOverride).toBe("A shorter summary.");
  });

  it("adding nothing changes nothing", () => {
    const before = useResumeAnalyzeStore.getState().analysisBullets;
    expect(useResumeAnalyzeStore.getState().appendAnalysisBullets([])).toBe(2);
    expect(useResumeAnalyzeStore.getState().analysisBullets).toBe(before);
  });
});

describe("applying many fixes at once", () => {
  it("puts each rewrite on its bullet and marks it applied", () => {
    useResumeAnalyzeStore.getState().applyLineFixes({ 0: "Built line zero for [N] teams.", 1: " Led line one for [N] stores. " });
    const st = useResumeAnalyzeStore.getState();
    expect(st.lineOverrides).toEqual({ 0: "Built line zero for [N] teams.", 1: "Led line one for [N] stores." });
    expect(st.rewriteEdits).toEqual(st.lineOverrides);
    expect(st.acceptedBullets).toEqual({ 0: "ai", 1: "ai" });
  });

  it("keeps the edits it was not asked about", () => {
    const store = useResumeAnalyzeStore.getState();
    store.acceptBullet(1, "My own words for line one.", "custom");
    store.applyLineFixes({ 0: "Built line zero for [N] teams." });
    const st = useResumeAnalyzeStore.getState();
    expect(st.lineOverrides).toEqual({ 0: "Built line zero for [N] teams.", 1: "My own words for line one." });
    expect(st.acceptedBullets).toEqual({ 0: "ai", 1: "custom" });
  });

  it("drops a fix for a bullet that is not in the list, and an empty one", () => {
    useResumeAnalyzeStore.getState().applyLineFixes({ 5: "Nowhere to land.", [-1]: "Nor here.", 1: "   " });
    expect(useResumeAnalyzeStore.getState().lineOverrides).toEqual({});
  });

  it("a fix can land on a bullet that was just added", () => {
    const store = useResumeAnalyzeStore.getState();
    const start = store.appendAnalysisBullets([bullet("Line two", 50)]);
    store.applyLineFixes({ [start]: "Scheduled line two for [N] warehouses." });
    expect(useResumeAnalyzeStore.getState().lineOverrides).toEqual({ 2: "Scheduled line two for [N] warehouses." });
  });
});

describe("a saved draft that points past the list", () => {
  it("restores the edits for bullets that exist and drops the rest", () => {
    const store = useResumeAnalyzeStore.getState();
    const start = store.appendAnalysisBullets([bullet("Line two", 50)]);
    store.applyLineFixes({ 0: "Built line zero for [N] teams.", [start]: "Scheduled line two for [N] warehouses." });
    store.persistEdits("draft-1");

    // The same analysis opened again: the scan's own two bullets, no added one.
    store.hydrateFromAnalysis({
      extractedText: "• Line zero\n• Line one\n",
      bulletAnalysis: [bullet("Line zero"), bullet("Line one")],
      resumeHeader: [],
      structuredResume: null,
      bulletMap: [],
    });
    expect(useResumeAnalyzeStore.getState().restoreEdits("draft-1")).toBe(true);
    const st = useResumeAnalyzeStore.getState();
    expect(st.lineOverrides).toEqual({ 0: "Built line zero for [N] teams." });
    expect(st.rewriteEdits).toEqual({ 0: "Built line zero for [N] teams." });
    expect(st.acceptedBullets).toEqual({ 0: "ai" });
  });

  it("a new analysis starts with no added bullets", () => {
    const store = useResumeAnalyzeStore.getState();
    store.appendAnalysisBullets([bullet("Line two", 50)]);
    store.hydrateFromAnalysis({
      extractedText: "• Other\n",
      bulletAnalysis: [bullet("Other")],
      resumeHeader: [],
      structuredResume: null,
      bulletMap: [],
    });
    expect(useResumeAnalyzeStore.getState().analysisBullets.map((b) => b.originalBullet)).toEqual(["Other"]);
  });
});
