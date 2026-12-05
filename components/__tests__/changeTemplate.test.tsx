import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import TemplateFirstRunPicker from "@/components/TemplateBuilder/TemplateFirstRunPicker";
import TemplateBuilderTopBar from "@/components/TemplateBuilder/TemplateBuilderTopBar";
import { applyStylePresetTo } from "@/lib/stylePreset";
import { RESUME_STYLE_PRESETS } from "@/lib/resumeLayout";
import { templateGalleryEntries } from "@/lib/templateGallery";
import {
  consumeTemplateBuilderStructuredPrefill,
  hasPendingTemplateBuilderPrefill,
  mapStructuredResumeToTemplateData,
} from "@/lib/templateBuilderPrefill";
import { CHANGE_TEMPLATE_URL, handOffForTemplateChange } from "@/lib/tailorTemplateHandoff";
import { useTemplateBuilderStore } from "@/store/templateBuilderStore";
import { normalizeStructuredResume, type StructuredResume } from "@/store/resumeAnalyzeStore";
import type { TBStylePreset } from "@/components/TemplateBuilder/types";
import { applyFieldOverridesToStructured, patchStructuredWithOverrides, type LiveBulletItem } from "@/lib/resumeBulletMatch";

/**
 * "Change template" after an import.
 *
 * Someone who imported their résumé had no way back to the templates: the
 * Template Builder's gallery is a first-run screen that never re-appears once
 * there is content, and Tailor exports through one fixed LaTeX layout. These
 * pin the two promises the new control makes — the template changes, and the
 * content does not.
 */

const imported = (): StructuredResume => normalizeStructuredResume({
  full_name: "Alex Johnson",
  headline: "",
  location: "San Francisco, CA",
  email: "alex@example.com",
  phone: "(415) 555-0192",
  linkedin: "linkedin.com/in/alexjohnson",
  github: "github.com/alexjohnson",
  summary: "Full-stack engineer with 5 years building payments products.",
  skills: [
    { category: "Languages", items: ["TypeScript", "Python", "Go"] },
    { category: "Cloud", items: ["AWS", "Docker"] },
  ],
  experience: [
    {
      company: "Northgate Payments", role: "Software Engineer II",
      dates: "Jun 2022 – Present", location: "San Francisco, CA",
      bullets: ["Shipped a self-serve onboarding flow used by 40,000 merchants", "Cut failed-delivery tickets by 61%"],
    },
  ],
  education: [
    { institution: "UC Davis", degree: "B.S. Computer Science", dates: "2014 – 2018", location: "Davis, CA", bullets: [] },
  ],
  projects: [],
  extra_sections: [{ title: "Certifications", lines: ["AWS Solutions Architect – Associate"] }],
})!;

const creative = RESUME_STYLE_PRESETS.find((p) => p.enforcedLayout)!;
const technical = RESUME_STYLE_PRESETS.find((p) => !p.enforcedLayout && p.id !== creative.id)!;

/** Everything except the look. */
function content<T extends { customization: unknown }>(d: T): Omit<T, "customization"> {
  const rest: Partial<T> = { ...d };
  delete rest.customization;
  return rest as Omit<T, "customization">;
}

describe("switching template keeps the imported content", () => {
  beforeEach(() => {
    localStorage.clear();
    useTemplateBuilderStore.getState().replaceData(mapStructuredResumeToTemplateData(imported()));
  });

  it("changes the template and nothing else, through every switch", () => {
    const store = useTemplateBuilderStore.getState();
    const before = useTemplateBuilderStore.getState().data;
    expect(before.profile.name).toBe("Alex Johnson");

    // Into a creative preset (which enforces a layout) and back out again —
    // the two directions applyStylePresetTo treats differently.
    for (const preset of [creative, technical]) {
      applyStylePresetTo(store, preset, useTemplateBuilderStore.getState().data.customization.layout);
      const after = useTemplateBuilderStore.getState().data;
      expect(after.customization.stylePreset).toBe(preset.id);
      expect(after.customization.font).toBe(preset.font);
      expect(after.customization.accentColor).toBe(preset.accentColor);
      expect(content(after)).toEqual(content(before));
    }
    expect(useTemplateBuilderStore.getState().data.customization.layout).not.toBe(creative.enforcedLayout);
  });
});

describe("Template Builder top bar", () => {
  it("shows a Change template action that opens the gallery", () => {
    const onChangeTemplate = vi.fn();
    render(
      <TemplateBuilderTopBar
        atsScore={null}
        onOpenReview={() => {}}
        onLoadExample={() => {}}
        onImport={() => {}}
        onChangeTemplate={onChangeTemplate}
        onSave={() => {}}
        onDownload={() => {}}
        importing={false}
        saveBusy={false}
        saveFlash={false}
        savedBuilderId={null}
        signedIn
        isGenerating={false}
      />,
    );
    const btn = screen.queryByRole("button", { name: /change template/i });
    if (btn) {
      fireEvent.click(btn);
    } else {
      // Narrow test viewport: secondary actions live in the overflow menu.
      fireEvent.click(screen.getByRole("button", { name: /more/i }));
      fireEvent.click(screen.getByRole("menuitem", { name: /change template/i }));
    }
    expect(onChangeTemplate).toHaveBeenCalledTimes(1);
  });
});

describe("TemplateFirstRunPicker in change mode", () => {
  const entries = templateGalleryEntries();

  it("offers only restyling — no example search that would replace the résumé", () => {
    const { container } = render(
      <TemplateFirstRunPicker mode="change" currentPresetId={entries[0].id} onPick={() => {}} onSkip={() => {}} />,
    );
    expect(screen.getByRole("heading", { level: 1, name: /change template/i })).toBeTruthy();
    expect(container.querySelector("[data-first-run-search]")).toBeNull();
    expect(screen.getByText(/your content stays/i)).toBeTruthy();
    expect(container.querySelectorAll("[data-first-run-card]")).toHaveLength(entries.length);
  });

  it("marks the current template and hands back the one picked", () => {
    const onPick = vi.fn();
    const { container } = render(
      <TemplateFirstRunPicker mode="change" currentPresetId={entries[0].id} onPick={onPick} onSkip={() => {}} />,
    );
    const current = container.querySelector(`[data-first-run-card="${entries[0].id}"]`)!;
    expect(current.getAttribute("aria-current")).toBe("true");
    const other = entries[1];
    fireEvent.click(container.querySelector(`[data-first-run-card="${other.id}"]`)!);
    expect(onPick).toHaveBeenCalledWith(other.id as TBStylePreset);
  });

  it("lets you back out without changing anything", () => {
    const onSkip = vi.fn();
    render(<TemplateFirstRunPicker mode="change" onPick={() => {}} onSkip={onSkip} />);
    fireEvent.click(screen.getByRole("button", { name: /keep current template/i }));
    expect(onSkip).toHaveBeenCalledTimes(1);
  });

  it("leaves the cold-open picker as it was", () => {
    const { container } = render(<TemplateFirstRunPicker onPick={() => {}} onSkip={() => {}} />);
    expect(container.querySelector("[data-first-run-search]")).not.toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: /start your résumé/i })).toBeTruthy();
  });
});

describe("Tailor → Template Builder hand-off", () => {
  beforeEach(() => sessionStorage.clear());

  it("carries the tailored content and opens the gallery in change mode", () => {
    const tailored = imported();
    // What patchStructuredWithOverrides produces after an accepted rewrite.
    tailored.experience[0].bullets[1] = "Cut failed-delivery tickets by 61% by rebuilding retry logic in Go";

    expect(handOffForTemplateChange(tailored)).toBe(CHANGE_TEMPLATE_URL);
    expect(CHANGE_TEMPLATE_URL).toContain("changeTemplate=1");
    expect(hasPendingTemplateBuilderPrefill()).toBe(true);

    const arrived = consumeTemplateBuilderStructuredPrefill()!;
    expect(arrived.profile.name).toBe("Alex Johnson");
    expect(arrived.profile.email).toBe("alex@example.com");
    expect(arrived.workExperiences[0].company).toBe("Northgate Payments");
    expect(arrived.workExperiences[0].bullets).toContain("rebuilding retry logic in Go");
    expect(arrived.educations[0].school).toBe("UC Davis");
  });

  // After "Generate PDF" the API streams the exact document it rendered
  // (`structured_doc`: accepted suggestions + its own body rewrites applied),
  // and Tailor stores it as structuredUpload. The button rebuilds from that
  // plus the screen's overrides — this pins that the PDF's text is what
  // arrives, and that a line override keyed to a bullet the server has since
  // rewritten does not drag the old wording back over it.
  it("carries what the generated PDF says, not the pre-generation text", () => {
    const serverDoc = normalizeStructuredResume({
      ...imported(),
      summary: "Payments engineer who ships merchant onboarding at scale.",
      experience: [{
        ...imported().experience[0],
        bullets: [
          "Shipped self-serve onboarding to 40,000 merchants in Go and TypeScript",
          "Cut failed-delivery tickets by 61%",
        ],
      }],
    })!;
    const bulletAnalysis: LiveBulletItem[] = [{
      originalBullet: "Shipped a self-serve onboarding flow used by 40,000 merchants",
      score: 0, issues: [], improvedBullet: "",
    }];
    const current = applyFieldOverridesToStructured(
      patchStructuredWithOverrides(serverDoc, bulletAnalysis, { 0: "Stale pre-generation rewrite" }),
      { "exp.0.role": "Senior Software Engineer" },
    );

    expect(handOffForTemplateChange(current)).toBe(CHANGE_TEMPLATE_URL);
    const arrived = consumeTemplateBuilderStructuredPrefill()!;
    expect(arrived.profile.summary).toBe("Payments engineer who ships merchant onboarding at scale.");
    expect(arrived.workExperiences[0].bullets).toContain("in Go and TypeScript");
    expect(arrived.workExperiences[0].bullets).not.toContain("Stale pre-generation rewrite");
    expect(arrived.workExperiences[0].jobTitle).toBe("Senior Software Engineer");
  });

  it("does not send anyone to an empty builder when there is nothing to carry", () => {
    expect(handOffForTemplateChange(null)).toBeNull();
    expect(hasPendingTemplateBuilderPrefill()).toBe(false);
  });
});
