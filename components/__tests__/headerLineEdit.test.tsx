import { describe, expect, it, vi } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import AnalyzeLiveResumeBody, {
  isGluedCopyOfLine,
  readEditedLineText,
} from "@/components/AnalyzeLiveResumeBody";
import type { StructuredResume } from "@/store/resumeAnalyzeStore";
import { applyFieldOverridesToStructured } from "@/lib/resumeBulletMatch";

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
  summary: "Senior Fullstack Developer with 7+ years building web applications.",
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

/** The saved résumé's fields these tests read back. */
type Saved = {
  summary: string; full_name: string; headline: string; email: string; location: string;
  education: Array<Record<string, string>>;
  experience: Array<{ role: string }>;
};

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

describe("editing the summary and header on the Tailor preview", () => {
  // Tailor passes no summary handler, so the summary could not be typed into
  // there at all. It now edits like any other line.
  it("the summary is editable when only a field handler is passed", () => {
    const onFieldEdit = vi.fn();
    const { container } = mount({ onFieldEdit, onSummaryEdit: undefined });
    const el = box(container, "summary");
    expect(el.getAttribute("contenteditable")).toBe("true");
    el.textContent = "Software engineer building ML inference and data pipelines.";
    fireEvent.blur(el);
    expect(onFieldEdit).toHaveBeenCalledWith(
      "summary",
      "Software engineer building ML inference and data pipelines.",
    );
  });

  it("Analyze keeps its own summary handler", () => {
    const onFieldEdit = vi.fn();
    const onSummaryEdit = vi.fn();
    const { container } = mount({ onFieldEdit, onSummaryEdit });
    const el = box(container, "summary");
    el.textContent = "New summary.";
    fireEvent.blur(el);
    expect(onSummaryEdit).toHaveBeenCalledWith("New summary.");
    expect(onFieldEdit).not.toHaveBeenCalled();
  });

  it("an edited summary is drawn from the override", () => {
    const { container } = mount({
      onSummaryEdit: undefined,
      fieldOverrides: { summary: "Software engineer building ML pipelines." },
    });
    expect(box(container, "summary").textContent).toBe("Software engineer building ML pipelines.");
  });

  it("summary, name, headline, contact and education edits reach the saved résumé", () => {
    const out = applyFieldOverridesToStructured(structured, {
      summary: "Software engineer building ML pipelines.",
      "header.name": "Parth B. Bhodia",
      "header.headline": "Software Engineer, ML Systems",
      "header.contact.0": "parth@new.example",
      "header.contact.1": "Newark",
      "edu.0.head": "UMBC | Baltimore, MD | Aug 2021 - May 2023",
      "edu.0.degree": "M.S. Computer Science",
      "exp.0.head": "Senior Software Engineer | Eccalon LLC | May 2022 - Present",
    }) as unknown as Saved;
    expect(out.summary).toBe("Software engineer building ML pipelines.");
    expect(out.full_name).toBe("Parth B. Bhodia");
    expect(out.headline).toBe("Software Engineer, ML Systems");
    expect(out.email).toBe("parth@new.example");
    expect(out.location).toBe("Newark"); // phone is empty, so item 1 is the location
    expect(out.education[0]).toMatchObject({
      institution: "UMBC",
      location: "Baltimore, MD",
      dates: "Aug 2021 - May 2023",
      degree: "M.S. Computer Science",
    });
    expect(out.experience[0].role).toBe("Senior Software Engineer");
    // The original is not touched.
    expect((structured as unknown as Saved).summary).toMatch(/^Senior Fullstack Developer/);
  });

  it("does not guess which field a contact item is when the location has a comma", () => {
    const withComma = { ...(structured as object), location: "Jersey City, New Jersey" } as never;
    const out = applyFieldOverridesToStructured(withComma, { "header.contact.1": "Newark" }) as unknown as Saved;
    expect(out.location).toBe("Jersey City, New Jersey");
  });
});
