import { beforeEach, describe, expect, it } from "vitest";
import {
  BUILDER_DRAFT_KEY, BUILDER_TAB_MARKER, loadBuilderDraftForTab, withoutPosting,
} from "@/lib/builderDraft";

const SAVED = {
  company: "Amazon", role: "Sr. Software Dev Engineer", jd: "We build healthcare AI…", jobUrl: "https://x",
  tailorJobs: [{ id: "j1" }], activeTailorJobId: "j1",
  builderSession: {
    v: 1, candidateProfile: "Parth…", uploadedFileName: "resume.pdf", structuredUpload: { profile: "p", structured: {} },
    baseFolder: "base", result: { ratings: {} }, suggestions: [{ id: "s" }], suggestResearchDigest: "d",
  },
};

describe("a new browser tab forgets the old posting", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem(BUILDER_DRAFT_KEY, JSON.stringify({ ...SAVED, _ts: Date.now() }));
  });

  it("starts without the posting and keeps the uploaded résumé", () => {
    const d = loadBuilderDraftForTab();
    expect(d.jd).toBeUndefined();
    expect(d.company).toBeUndefined();
    expect(d.role).toBeUndefined();
    expect(d.jobUrl).toBeUndefined();
    expect(d.tailorJobs).toBeUndefined();
    const s = d.builderSession as Record<string, unknown>;
    expect(s.candidateProfile).toBe("Parth…");
    expect(s.structuredUpload).toEqual({ profile: "p", structured: {} });
    expect(s.uploadedFileName).toBe("resume.pdf");
    expect(s.result).toBeUndefined();
    expect(s.suggestions).toBeUndefined();
  });

  it("keeps everything on a reload of the same tab", () => {
    loadBuilderDraftForTab();
    localStorage.setItem(BUILDER_DRAFT_KEY, JSON.stringify({ ...SAVED, _ts: Date.now() }));
    expect(loadBuilderDraftForTab().jd).toBe(SAVED.jd);
    expect(sessionStorage.getItem(BUILDER_TAB_MARKER)).toBe("1");
  });

  it("saves the fresh start, so the next read agrees with the first", () => {
    loadBuilderDraftForTab();
    expect(loadBuilderDraftForTab().jd).toBeUndefined();
  });

  it("leaves a draft without a session alone apart from the posting", () => {
    expect(withoutPosting({ jd: "x", other: 1 })).toEqual({ other: 1 });
  });

  it("does nothing on an empty draft", () => {
    localStorage.clear();
    expect(loadBuilderDraftForTab()).toEqual({});
    expect(localStorage.getItem(BUILDER_DRAFT_KEY)).toBeNull();
  });
});
