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

describe("the figures a rewrite wrote", () => {
  const written = { 0: "Built line zero for 4 teams.", 1: "Led line one for 12 stores, cutting waste by 35%." };

  it("are kept with the lines they were written into", () => {
    useResumeAnalyzeStore.getState().applyLineFixes(written, { 0: ["4"], 1: ["12", "35%"] });
    expect(useResumeAnalyzeStore.getState().estimatedFigures).toEqual({ 0: ["4"], 1: ["12", "35%"] });
  });

  it("are not kept for a fix that had nowhere to land", () => {
    useResumeAnalyzeStore.getState().applyLineFixes({ 0: written[0], 9: "Nowhere to land for 3 teams." }, { 0: ["4"], 9: ["3"] });
    expect(useResumeAnalyzeStore.getState().estimatedFigures).toEqual({ 0: ["4"] });
  });

  it("a second rewrite of a line replaces what was listed for it, and leaves other lines alone", () => {
    const store = useResumeAnalyzeStore.getState();
    store.applyLineFixes(written, { 0: ["4"], 1: ["12", "35%"] });
    store.applyLineFixes({ 1: "Led line one for the region." });
    expect(useResumeAnalyzeStore.getState().estimatedFigures).toEqual({ 0: ["4"] });
    store.applyLineFixes({ 0: "Built line zero for 7 teams." }, { 0: ["7"] });
    expect(useResumeAnalyzeStore.getState().estimatedFigures).toEqual({ 0: ["7"] });
  });

  it("the person can say one figure is right, a whole line, or all of them", () => {
    const store = useResumeAnalyzeStore.getState();
    store.applyLineFixes(written, { 0: ["4"], 1: ["12", "35%"] });
    store.confirmEstimates(1, "12");
    expect(useResumeAnalyzeStore.getState().estimatedFigures).toEqual({ 0: ["4"], 1: ["35%"] });
    store.confirmEstimates(1, "35%");
    expect(useResumeAnalyzeStore.getState().estimatedFigures).toEqual({ 0: ["4"] });
    store.applyLineFixes(written, { 0: ["4"], 1: ["12", "35%"] });
    store.confirmEstimates(1);
    expect(useResumeAnalyzeStore.getState().estimatedFigures).toEqual({ 0: ["4"] });
    store.applyLineFixes(written, { 0: ["4"], 1: ["12", "35%"] });
    store.confirmEstimates();
    expect(useResumeAnalyzeStore.getState().estimatedFigures).toEqual({});
  });

  it("saying a figure is right changes nothing in the résumé", () => {
    const store = useResumeAnalyzeStore.getState();
    store.applyLineFixes(written, { 0: ["4"], 1: ["12", "35%"] });
    const before = useResumeAnalyzeStore.getState();
    store.confirmEstimates(1, "12");
    store.confirmEstimates(7);
    const after = useResumeAnalyzeStore.getState();
    // The same objects: a recount is not asked for and "Fix all" does not read it as an edit.
    expect(after.lineOverrides).toBe(before.lineOverrides);
    expect(after.acceptedBullets).toBe(before.acceptedBullets);
    expect(after.summaryOverride).toBe(before.summaryOverride);
    expect(after.hiddenPaths).toBe(before.hiddenPaths);
  });

  it("another résumé starts with none", () => {
    const store = useResumeAnalyzeStore.getState();
    store.applyLineFixes(written, { 0: ["4"] });
    store.hydrateFromAnalysis({ extractedText: "• Other", bulletAnalysis: [bullet("Other")], resumeHeader: [], structuredResume: null, bulletMap: [] });
    expect(useResumeAnalyzeStore.getState().estimatedFigures).toEqual({});
  });

  it("are saved with a draft and come back with it", () => {
    const store = useResumeAnalyzeStore.getState();
    store.applyLineFixes(written, { 0: ["4"], 1: ["12", "35%"] });
    store.persistEdits("draft-1");
    store.confirmEstimates();
    expect(useResumeAnalyzeStore.getState().estimatedFigures).toEqual({});
    expect(store.restoreEdits("draft-1")).toBe(true);
    expect(useResumeAnalyzeStore.getState().estimatedFigures).toEqual({ 0: ["4"], 1: ["12", "35%"] });
    expect(useResumeAnalyzeStore.getState().lineOverrides).toEqual(written);
  });

  it("a saved figure for a line whose edit did not come back is dropped", () => {
    const store = useResumeAnalyzeStore.getState();
    const start = store.appendAnalysisBullets([bullet("Line two", 50)]);
    store.applyLineFixes({ 0: written[0], [start]: "Scheduled line two for 6 warehouses." }, { 0: ["4"], [start]: ["6"] });
    store.persistEdits("draft-2");
    // A later sitting: the scan lists two bullets, so the added one is gone.
    store.hydrateFromAnalysis({
      extractedText: "• Line zero\n• Line one\n",
      bulletAnalysis: [bullet("Line zero"), bullet("Line one")],
      resumeHeader: [],
      structuredResume: null,
      bulletMap: [],
    });
    expect(store.restoreEdits("draft-2")).toBe(true);
    expect(useResumeAnalyzeStore.getState().estimatedFigures).toEqual({ 0: ["4"] });
  });

  it("a draft saved before figures were kept restores with none", () => {
    localStorage.setItem("rn_az_edit_v2_old", JSON.stringify({
      version: 2,
      lineOverrides: { 0: written[0] },
      rewriteEdits: {},
      acceptedBullets: { 0: "ai" },
      savedAt: "2026-11-01T00:00:00.000Z",
    }));
    expect(useResumeAnalyzeStore.getState().restoreEdits("old")).toBe(true);
    expect(useResumeAnalyzeStore.getState().estimatedFigures).toEqual({});
    expect(useResumeAnalyzeStore.getState().lineOverrides).toEqual({ 0: written[0] });
  });
});
