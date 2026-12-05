import { beforeEach, describe, expect, it } from "vitest";
import {
  BUILDER_DRAFTS_KEY, BUILDER_DRAFT_KEY, BUILDER_TAB_MARKER, MAX_TAB_DRAFTS,
  builderTabId, loadBuilderDraft, patchBuilderDraft, withoutPosting,
} from "@/lib/builderDraft";

const SAVED = {
  company: "Amazon", role: "Sr. Software Dev Engineer", jd: "We build healthcare AI…", jobUrl: "https://x",
  tailorJobs: [{ id: "j1" }], activeTailorJobId: "j1",
  builderSession: {
    v: 1, candidateProfile: "Parth…", uploadedFileName: "resume.pdf", structuredUpload: { profile: "p", structured: {} },
    baseFolder: "base", result: { ratings: {} }, suggestions: [{ id: "s" }], suggestResearchDigest: "d",
  },
};

/** A new browser tab: sessionStorage is per tab, localStorage is shared. */
function openNewTab(): void {
  sessionStorage.clear();
}

/** Switch to a tab that already has an id (what a reload of that tab sees). */
function switchToTab(id: string): void {
  sessionStorage.setItem(BUILDER_TAB_MARKER, id);
}

function stored(): Record<string, Record<string, unknown>> {
  return JSON.parse(localStorage.getItem(BUILDER_DRAFTS_KEY) ?? "{}");
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe("each tab keeps its own posting", () => {
  it("two tabs tailoring two postings do not overwrite each other", () => {
    patchBuilderDraft({ company: "Amazon", jd: "Healthcare AI" });
    const tabA = builderTabId();

    openNewTab();
    patchBuilderDraft({ company: "Google", jd: "Android platform" });
    const tabB = builderTabId();
    expect(tabB).not.toBe(tabA);

    switchToTab(tabA);
    expect(loadBuilderDraft().company).toBe("Amazon");
    expect(loadBuilderDraft().jd).toBe("Healthcare AI");
    switchToTab(tabB);
    expect(loadBuilderDraft().company).toBe("Google");

    const map = stored();
    expect(map[tabA].company).toBe("Amazon");
    expect(map[tabB].company).toBe("Google");
  });

  it("a reload of the same tab gets its whole draft back", () => {
    patchBuilderDraft(SAVED);
    const id = builderTabId();
    switchToTab(id); // reload: same sessionStorage
    expect(loadBuilderDraft().jd).toBe(SAVED.jd);
    expect(loadBuilderDraft().builderSession).toEqual(SAVED.builderSession);
  });
});

describe("a new tab starts from the latest résumé without its posting", () => {
  it("keeps the uploaded résumé and drops the posting and its work", () => {
    patchBuilderDraft(SAVED);
    openNewTab();
    const d = loadBuilderDraft();
    expect(d.jd).toBeUndefined();
    expect(d.company).toBeUndefined();
    expect(d.tailorJobs).toBeUndefined();
    const s = d.builderSession as Record<string, unknown>;
    expect(s.candidateProfile).toBe("Parth…");
    expect(s.uploadedFileName).toBe("resume.pdf");
    expect(s.result).toBeUndefined();
    expect(s.suggestions).toBeUndefined();
  });

  it("takes the résumé from the tab saved most recently", () => {
    patchBuilderDraft({ builderSession: { candidateProfile: "old résumé" } });
    const tabA = builderTabId();
    openNewTab();
    patchBuilderDraft({ builderSession: { candidateProfile: "new résumé" } });
    // Make tab A older than tab B whatever the clock did between the writes.
    const map = stored();
    map[tabA]._ts = Date.now() - 60_000;
    localStorage.setItem(BUILDER_DRAFTS_KEY, JSON.stringify(map));
    openNewTab();
    expect((loadBuilderDraft().builderSession as Record<string, unknown>).candidateProfile).toBe("new résumé");
  });

  it("does nothing on an empty browser", () => {
    expect(loadBuilderDraft()).toEqual({});
    expect(localStorage.getItem(BUILDER_DRAFTS_KEY)).toBeNull();
  });

  it("leaves a draft without a session alone apart from the posting", () => {
    expect(withoutPosting({ jd: "x", other: 1 })).toEqual({ other: 1 });
  });
});

describe("carrying over the draft saved before tabs had ids", () => {
  it("a tab opened before the change keeps the whole shared draft", () => {
    localStorage.setItem(BUILDER_DRAFT_KEY, JSON.stringify({ ...SAVED, _ts: Date.now() }));
    sessionStorage.setItem(BUILDER_TAB_MARKER, "1");
    expect(loadBuilderDraft().jd).toBe(SAVED.jd);
    expect(sessionStorage.getItem(BUILDER_TAB_MARKER)).not.toBe("1");
  });

  it("a new tab takes the résumé from the shared draft, not the posting", () => {
    localStorage.setItem(BUILDER_DRAFT_KEY, JSON.stringify({ ...SAVED, _ts: Date.now() }));
    const d = loadBuilderDraft();
    expect(d.jd).toBeUndefined();
    expect((d.builderSession as Record<string, unknown>).candidateProfile).toBe("Parth…");
  });
});

describe("old drafts do not pile up", () => {
  it("drops drafts older than a week", () => {
    localStorage.setItem(BUILDER_DRAFTS_KEY, JSON.stringify({ old: { jd: "x", _ts: Date.now() - 8 * 86_400_000 } }));
    switchToTab("old");
    expect(loadBuilderDraft()).toEqual({});
  });

  it(`keeps at most ${MAX_TAB_DRAFTS} tabs, always including this one`, () => {
    const many: Record<string, unknown> = {};
    for (let i = 0; i < MAX_TAB_DRAFTS + 5; i += 1) many[`t${i}`] = { jd: `p${i}`, _ts: Date.now() - (i + 1) * 1000 };
    localStorage.setItem(BUILDER_DRAFTS_KEY, JSON.stringify(many));
    switchToTab("mine");
    patchBuilderDraft({ jd: "mine" });
    const map = stored();
    expect(Object.keys(map)).toHaveLength(MAX_TAB_DRAFTS);
    expect(map.mine.jd).toBe("mine");
    expect(map.t0).toBeTruthy(); // newest others kept
    expect(map[`t${MAX_TAB_DRAFTS + 4}`]).toBeUndefined(); // oldest dropped
  });
});
