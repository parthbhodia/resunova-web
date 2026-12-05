/**
 * Tailoring stays on the job tab it was made for.
 *
 * The page keeps one shared résumé (the base) and shows the active tab's copy
 * of it. These tests drive the real switcher with a page model built from the
 * same helpers ResumeBuilder calls: `tailorResumeLayer` when a tab is left,
 * `tailorResumeForJob` when one is shown, and `tailorResumeFromGenerated` when
 * a generated document lands for a tab that is no longer on screen.
 */
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { useTailorJobSwitcher } from "@/hooks/useTailorJobSwitcher";
import { addSkillsToStructured } from "@/lib/addSkillsToStructured";
import { removeSkill } from "@/lib/skillsEntry";
import { structuredToPlainText } from "@/lib/structuredResumeText";
import {
  createTailorJob,
  emptyTailorJobWork,
  parsePersistedTailorJobs,
  persistTailorJob,
  tailorResumeForJob,
  tailorResumeFromGenerated,
  tailorResumeLayer,
  type TailorJobFields,
  type TailorJobTarget,
  type TailorResumeDoc,
} from "@/lib/tailorJobTarget";
import type { AddressedGapAction } from "@/lib/types";
import type { StructuredResume } from "@/store/resumeAnalyzeStore";
import {
  emptyTailorInflight,
  resetTailorWorkspaceMemoryForTests,
  useTailorWorkspaceStore,
} from "@/store/tailorWorkspaceStore";
import { useSuggestionsStore } from "@/store/suggestionsStore";

const upload: StructuredResume = {
  full_name: "Jane Doe",
  headline: "Backend Engineer",
  location: "",
  email: "",
  phone: "",
  linkedin: "",
  github: "",
  summary: "Builds APIs.",
  skills: [{ category: "Languages", items: ["Python"] }],
  experience: [],
  education: [],
  projects: [],
  extra_sections: [],
} as unknown as StructuredResume;

const BASE: TailorResumeDoc = {
  candidateProfile: "Jane Doe\nBuilds APIs.\nPython",
  structuredUpload: { profile: "Jane Doe\nBuilds APIs.\nPython", structured: upload },
};

/** What `structured_doc` streams back: the document rendered for Stripe's JD. */
const tailoredForStripe: StructuredResume = {
  ...upload,
  summary: "Builds payment APIs at scale for Stripe-style platforms.",
  skills: [{ category: "Languages", items: ["Python", "Go"] }],
} as StructuredResume;

type Page = {
  base: TailorResumeDoc;
  live: TailorResumeDoc;
  company: string;
  addressedGaps: string[];
  addressedGapActions: AddressedGapAction[];
};

function makePage(): Page {
  return { base: BASE, live: BASE, company: "", addressedGaps: [], addressedGapActions: [] };
}

function pageSwitcher(page: Page) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { suggestions, ...blank } = emptyTailorJobWork();
  const getWork = (): TailorJobFields => ({
    ...blank,
    company: page.company,
    addressedGaps: page.addressedGaps,
    addressedGapActions: page.addressedGapActions,
    tailoredResume: tailorResumeLayer(page.live, page.base),
  });
  const apply = (job: TailorJobTarget) => {
    page.company = job.work.company;
    page.addressedGaps = job.work.addressedGaps;
    page.addressedGapActions = job.work.addressedGapActions;
    page.live = tailorResumeForJob(job.work, page.base);
  };
  return renderHook(() => useTailorJobSwitcher({ getWork, apply }));
}

function skills(doc: TailorResumeDoc): string[] {
  return (doc.structuredUpload?.structured.skills ?? []).flatMap((g) => g.items ?? []);
}

/** `handleAddSkill`: the visible copy gets the word, the tab gets the receipt. */
function addSkillOnScreen(page: Page, name: string) {
  const prev = page.live.structuredUpload!;
  const res = addSkillsToStructured(prev.structured, [name], "Tools");
  const profile = structuredToPlainText(res.structured) || prev.profile;
  page.live = { candidateProfile: profile, structuredUpload: { profile, structured: res.structured } };
  page.addressedGaps = [...page.addressedGaps, name];
  page.addressedGapActions = [
    ...page.addressedGapActions,
    { id: `kw:${name}`, label: name, type: "keyword", appliedText: name, via: "skills" },
  ];
}

/** The change log's undo for a skills add. */
function undoSkillOnScreen(page: Page, name: string) {
  const prev = page.live.structuredUpload!;
  const res = removeSkill(prev.structured, name);
  expect(res.removed).toBe(true);
  const profile = structuredToPlainText(res.structured) || prev.profile;
  page.live = { candidateProfile: profile, structuredUpload: { profile, structured: res.structured } };
  page.addressedGaps = page.addressedGaps.filter((g) => g !== name);
  page.addressedGapActions = page.addressedGapActions.filter((a) => a.label !== name);
}

describe("tailoring stays on its job tab", () => {
  beforeEach(() => {
    localStorage.clear();
    resetTailorWorkspaceMemoryForTests();
    useSuggestionsStore.getState().reset();
    const fresh = createTailorJob({ id: "seed" });
    useTailorWorkspaceStore.setState({
      targets: [fresh],
      activeId: fresh.id,
      inflight: emptyTailorInflight(),
    });
  });

  it("a generated document for job A never reaches job B", () => {
    const page = makePage();
    const { result } = pageSwitcher(page);
    act(() => result.current.bootTailorJobs());
    page.company = "Stripe";
    const jobA = useTailorWorkspaceStore.getState().activeId;

    // structured_doc for the job on screen: the page swaps in the tailored doc.
    page.live = { ...page.live, structuredUpload: { profile: BASE.candidateProfile!, structured: tailoredForStripe } };

    act(() => {
      expect(result.current.openBlankJob()).toBe(true);
    });
    // Job B shows the upload, exactly: preview, rescore, generate and the
    // template hand-off all read this.
    expect(page.live).toBe(BASE);
    expect(page.live.structuredUpload?.structured.summary).toBe("Builds APIs.");
    expect(skills(page.live)).toEqual(["Python"]);

    act(() => result.current.focusJob(jobA));
    expect(page.live.structuredUpload?.structured).toBe(tailoredForStripe);
    expect(page.base).toBe(BASE);
  });

  it("a generated document that lands after the user left job A goes to A, not the screen", () => {
    const page = makePage();
    const { result } = pageSwitcher(page);
    act(() => result.current.bootTailorJobs());
    const jobA = useTailorWorkspaceStore.getState().activeId;
    act(() => {
      result.current.openBlankJob();
    });
    const jobB = useTailorWorkspaceStore.getState().activeId;

    // generate()'s structured_doc branch for a job that is not current.
    act(() => {
      useTailorWorkspaceStore.getState().patch(jobA, {
        tailoredResume: tailorResumeFromGenerated(BASE.candidateProfile, tailoredForStripe),
      });
    });
    expect(page.live).toBe(BASE);

    act(() => result.current.focusJob(jobA));
    expect(page.live.structuredUpload?.structured).toBe(tailoredForStripe);
    act(() => result.current.focusJob(jobB));
    expect(page.live).toBe(BASE);
  });

  it("a skill added on A stays off B and still undoes on A", () => {
    const page = makePage();
    const { result } = pageSwitcher(page);
    act(() => result.current.bootTailorJobs());
    const jobA = useTailorWorkspaceStore.getState().activeId;

    addSkillOnScreen(page, "Kubernetes");
    expect(skills(page.live)).toContain("Kubernetes");

    act(() => {
      result.current.openBlankJob();
    });
    const jobB = useTailorWorkspaceStore.getState().activeId;
    expect(skills(page.live)).not.toContain("Kubernetes");
    expect(page.live.candidateProfile).not.toContain("Kubernetes");
    expect(page.addressedGapActions).toEqual([]);

    act(() => result.current.focusJob(jobA));
    expect(skills(page.live)).toContain("Kubernetes");
    expect(page.addressedGapActions.map((a) => a.label)).toEqual(["Kubernetes"]);

    undoSkillOnScreen(page, "Kubernetes");
    expect(skills(page.live)).not.toContain("Kubernetes");

    act(() => result.current.focusJob(jobB));
    act(() => result.current.focusJob(jobA));
    expect(skills(page.live)).not.toContain("Kubernetes");
    expect(page.addressedGapActions).toEqual([]);
    expect(page.base).toBe(BASE);
  });

  it("a refresh reopens job A with its own copy and leaves B on the base", () => {
    const page = makePage();
    const { result, unmount } = pageSwitcher(page);
    act(() => result.current.bootTailorJobs());
    const jobA = useTailorWorkspaceStore.getState().activeId;
    addSkillOnScreen(page, "Kubernetes");
    act(() => {
      result.current.openBlankJob();
    });
    act(() => result.current.focusJob(jobA));
    unmount();

    // Fresh tab: the module memory is gone, the draft holds the jobs.
    resetTailorWorkspaceMemoryForTests();
    const blank = createTailorJob({ id: "fresh-mount" });
    useTailorWorkspaceStore.setState({ targets: [blank], activeId: blank.id, inflight: emptyTailorInflight() });
    const reloaded = makePage();
    const again = pageSwitcher(reloaded);
    act(() => again.result.current.bootTailorJobs());

    expect(useTailorWorkspaceStore.getState().activeId).toBe(jobA);
    expect(skills(reloaded.live)).toContain("Kubernetes");
    const jobB = useTailorWorkspaceStore.getState().targets.find((job) => job.id !== jobA)!;
    act(() => again.result.current.focusJob(jobB.id));
    expect(reloaded.live).toBe(BASE);
  });

  it("an old draft without per-tab résumés opens every tab on the shared résumé", () => {
    const saved = persistTailorJob(createTailorJob({ id: "old", work: { company: "Stripe", jd: "Payments" } }));
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { tailoredResume, ...legacy } = saved;
    const [job] = parsePersistedTailorJobs([legacy, { ...legacy, id: "junk", tailoredResume: "nope" }]);
    expect(job.work.tailoredResume).toBeNull();
    expect(tailorResumeForJob(job.work, BASE)).toBe(BASE);
    const junk = parsePersistedTailorJobs([{ ...legacy, id: "junk", tailoredResume: { candidateProfile: 7 } }]);
    expect(junk[0].work.tailoredResume).toBeNull();
  });

  it("a text-only edit is a tab copy even though the structured doc is shared", () => {
    const edited = { ...BASE, candidateProfile: `${BASE.candidateProfile}\nKafka` };
    expect(tailorResumeLayer(BASE, BASE)).toBeNull();
    expect(tailorResumeLayer({ ...BASE }, BASE)).toBeNull();
    expect(tailorResumeLayer(edited, BASE)?.candidateProfile).toContain("Kafka");
  });
});
