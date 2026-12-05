import { describe, expect, it, vi } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import AnalyzeLiveResumeBody, {
  isGluedCopyOfLine,
  readEditedLineText,
} from "@/components/AnalyzeLiveResumeBody";
import type { StructuredResume } from "@/store/resumeAnalyzeStore";

// Field report 2026-12-05: clicking into "University of Maryland, Baltimore
// County" on the Tailor preview and out again redrew the row as one plain
// line, "...Baltimore CountyAug 2021 - May 2023", and an edited job header
// came back italic and right-aligned. The header is stored as one line with
// " | " between its pieces and drawn as separate pieces; reading the box's
// text back lost the separators.

const structured: StructuredResume = {
  full_name: "Parth Bhodia",
  headline: "",
  location: "Jersey City",
  email: "parth@example.com",
  phone: "",
  linkedin: "",
  github: "",
  summary: "",
  skills: [],
  experience: [
    {
      company: "Eccalon LLC",
      role: "Senior Fullstack Developer",
      dates: "May 2022 - Present",
      location: "",
      bullets: ["Built scalable frontend UIs in Vue.js for federal platforms."],
    },
  ],
  education: [
    {
      institution: "University of Maryland, Baltimore County",
      degree: "Master of Science, Computer Science",
      dates: "Aug 2021 - May 2023",
      location: "",
    },
  ],
  projects: [],
  extra_sections: [],
} as unknown as StructuredResume;

function mount(props: Partial<Parameters<typeof AnalyzeLiveResumeBody>[0]> = {}) {
  return render(
    <AnalyzeLiveResumeBody
      extractedText=""
      resumeHeader={["Parth Bhodia", "parth@example.com"]}
      bulletAnalysis={[]}
      structuredResume={structured}
      structuredResumeAuthoritative
      activeCategory={null}
      rewriteEdits={{}}
      patchBulletRewrite={() => {}}
      previewLineOverrides={{}}
      patchPreviewLine={() => {}}
      fieldsEditable
      onFieldEdit={() => {}}
      onSummaryEdit={() => {}}
      {...props}
    />,
  );
}

const box = (c: HTMLElement, path: string) =>
  c.querySelector(`[data-field-path="${path}"]`) as HTMLElement;

describe("editing a header line on the preview", () => {
  it("clicking into a header and out again saves nothing", () => {
    const onFieldEdit = vi.fn();
    const { container } = mount({ onFieldEdit });
    for (const path of ["edu.0.head", "exp.0.head"]) {
      fireEvent.blur(box(container, path));
      // "" clears the override: the line is unchanged.
      expect(onFieldEdit).toHaveBeenLastCalledWith(path, "");
    }
  });

  it("an edited school keeps its dates as a separate piece", () => {
    const onFieldEdit = vi.fn();
    const { container } = mount({ onFieldEdit });
    const el = box(container, "edu.0.head");
    const school = el.querySelector("[data-header-seg]") as HTMLElement;
    school.textContent = "UMBC";
    fireEvent.blur(el);
    expect(onFieldEdit).toHaveBeenCalledWith("edu.0.head", "UMBC | Aug 2021 - May 2023");
  });

  it("an edited job title keeps the company and dates, and the dot is not saved as text", () => {
    const onFieldEdit = vi.fn();
    const { container } = mount({ onFieldEdit });
    const el = box(container, "exp.0.head");
    (el.querySelector("[data-header-seg]") as HTMLElement).textContent = "Senior Software Engineer";
    fireEvent.blur(el);
    expect(onFieldEdit).toHaveBeenCalledWith(
      "exp.0.head",
      "Senior Software Engineer | Eccalon LLC | May 2022 - Present",
    );
  });

  it("a saved edit is drawn as a header again: bold name, dates on the right", () => {
    const { container } = mount({
      fieldOverrides: { "edu.0.head": "UMBC | Aug 2021 - May 2023" },
    });
    const segs = Array.from(box(container, "edu.0.head").querySelectorAll("[data-header-seg]"));
    expect(segs.map((s) => s.textContent)).toEqual(["UMBC", "Aug 2021 - May 2023"]);
    expect((segs[0] as HTMLElement).style.fontWeight).toBe("700");
  });

  it("Escape puts the pieces back instead of printing the stored line", () => {
    const onFieldEdit = vi.fn();
    const { container } = mount({ onFieldEdit });
    const el = box(container, "edu.0.head");
    (el.querySelector("[data-header-seg]") as HTMLElement).textContent = "typo";
    fireEvent.keyDown(el, { key: "Escape" });
    expect(el.textContent).not.toContain("|");
    expect(readEditedLineText(el)).toBe("University of Maryland, Baltimore County | Aug 2021 - May 2023");
  });

  it("ignores an override the old read-back saved, so an open résumé draws correctly", () => {
    const glued = "University of Maryland, Baltimore CountyAug 2021 - May 2023";
    const original = "University of Maryland, Baltimore County | Aug 2021 - May 2023";
    expect(isGluedCopyOfLine(glued, original)).toBe(true);
    expect(isGluedCopyOfLine("Senior Fullstack Developer· Eccalon LLCMay 2022 - Present",
      "Senior Fullstack Developer | Eccalon LLC | May 2022 - Present")).toBe(true);
    // A real change is kept.
    expect(isGluedCopyOfLine("UMBCAug 2021 - May 2023", original)).toBe(false);
    expect(isGluedCopyOfLine("UMBC | Aug 2021 - May 2023", original)).toBe(false);

    const { container } = mount({ fieldOverrides: { "edu.0.head": glued } });
    const segs = box(container, "edu.0.head").querySelectorAll("[data-header-seg]");
    expect(segs).toHaveLength(2);
  });
});
