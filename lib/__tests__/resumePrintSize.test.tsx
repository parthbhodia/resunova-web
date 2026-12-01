/**
 * The downloaded résumé is the size the preview shows.
 *
 * Field report with the two files side by side: a one-page résumé looked full
 * in the Analyze preview and filled about half of the downloaded page. Two
 * causes, both pinned here. The style presets are written in points and were
 * written into CSS as pixels (a "10.5pt" body printed at 7.9pt), and the
 * preview reflowed the text at the width of its column instead of showing the
 * Letter page the PDF has.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render } from "@testing-library/react";
import {
  PRINT_PX_PER_PT,
  RESUME_STYLE_PRESETS,
  resolveResumeLayout,
  resumeLayoutCssVarsForPreviewStyle,
  resumeLayoutFromPreviewStyle,
} from "@/lib/resumeLayout";
import { cleanForExport } from "@/hooks/useHtmlPdfExport";
import AnalyzeLiveResumeBody, {
  buildBlocksFromStructured,
  splitContactOnCommas,
} from "@/components/AnalyzeLiveResumeBody";
import { normalizeStructuredResume, type StructuredResume } from "@/store/resumeAnalyzeStore";

const px = (v: string) => parseFloat(v);
const pt = (v: string) => px(v) / PRINT_PX_PER_PT;

describe("the Analyze and Tailor paper prints at the size the presets say", () => {
  it("is 96 CSS pixels to 72 points", () => {
    expect(PRINT_PX_PER_PT).toBeCloseTo(4 / 3, 6);
  });

  it("prints body text between 10 and 12 points in every style and size", () => {
    // The range university career offices give (Harvard 10 to 12, UMBC 10.5 to 12).
    for (const style of ["classic", "modern", "compact"] as const) {
      for (const size of ["small", "medium", "large"] as const) {
        const vars = resumeLayoutCssVarsForPreviewStyle(style, "standard", undefined, size);
        const body = pt(vars["--az-resume-body-font-size"]);
        // 9.99: pixels are kept to two decimals, so 10pt comes back as 9.9975.
        expect(body, `${style}/${size}`).toBeGreaterThanOrEqual(9.99);
        expect(body, `${style}/${size}`).toBeLessThanOrEqual(12);
      }
    }
  });

  it("converts the default style to its stated points, not the same number of pixels", () => {
    const classic = RESUME_STYLE_PRESETS.find((p) => p.id === "classic")!;
    const vars = resumeLayoutCssVarsForPreviewStyle("classic");
    expect(px(vars["--az-resume-body-font-size"])).toBeCloseTo(classic.bodyFont * PRINT_PX_PER_PT, 1);
    expect(px(vars["--az-resume-name-size"])).toBeCloseTo(classic.nameFont * PRINT_PX_PER_PT, 1);
    expect(px(vars["--az-resume-section-margin-top"])).toBeCloseTo(classic.sectionGap * PRINT_PX_PER_PT, 1);
  });

  it("leaves the page margins alone: they were already real inches", () => {
    expect(resumeLayoutCssVarsForPreviewStyle("classic")["--az-resume-paper-padding"]).toBe("54px 72px");
  });

  it("makes Small, Medium and Large three different sizes", () => {
    const sizes = (["small", "medium", "large"] as const).map((s) =>
      px(resumeLayoutCssVarsForPreviewStyle("classic", "standard", undefined, s)["--az-resume-body-font-size"]),
    );
    expect(sizes[0]).toBeLessThan(sizes[1]);
    expect(sizes[1]).toBeLessThan(sizes[2]);
  });

  it("does not convert Template Builder, whose preview already shows the true page", () => {
    const classic = RESUME_STYLE_PRESETS.find((p) => p.id === "classic")!;
    expect(resolveResumeLayout({ stylePreset: "classic" }).preset.bodyFont).toBe(classic.bodyFont);
    expect(resumeLayoutFromPreviewStyle("classic").preset.bodyFont).toBeGreaterThan(classic.bodyFont);
  });
});

describe("the preview shows the Letter page the PDF has", () => {
  const panel = readFileSync(join(process.cwd(), "components/AnnotatedResumePanel.tsx"), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

  it("lays the paper out 816px wide and shrinks it to fit with zoom", () => {
    expect(panel).toContain("const LETTER_WIDTH_PX = 816;");
    expect(panel).toMatch(/zoom: fitScale/);
    expect(panel.match(/width: LETTER_WIDTH_PX/g)?.length).toBeGreaterThanOrEqual(2);
  });

  it("no longer lets the paper reflow to the width of its column", () => {
    const paper = panel.slice(panel.indexOf("ref={paperRef}"), panel.indexOf("<PageBoundaryRule"));
    expect(paper).not.toContain('maxWidth: "100%"');
  });

  it("counts pages from the paper's own height, not a height its page rule inflates", () => {
    expect(panel).toContain("const h = el.offsetHeight;");
    expect(panel).not.toContain("const h = el.scrollHeight;");
  });

  it("sizes entry headings from the body size, so they follow Small / Medium / Large", () => {
    const body = readFileSync(join(process.cwd(), "components/AnalyzeLiveResumeBody.tsx"), "utf8");
    for (const fixed of ["fontSize: 10.8,", "fontSize: 10.65,", "fontSize: 9.5,", "? 10.25 :"]) {
      expect(body, fixed).not.toContain(fixed);
    }
  });
});

describe("the export does not print a highlighter over numbers", () => {
  it("clears the browser's default yellow on metric marks with highlights on", () => {
    const paper = document.createElement("div");
    paper.innerHTML = '<p>Grew sales <mark class="az-metric">40%</mark></p>';
    const clone = cleanForExport(paper, true);
    const css = clone.querySelector("style")?.textContent ?? "";
    expect(css).toMatch(/(^|\n)\s*\.az-metric\s*\{[^}]*background:\s*transparent\s*!important/);
    expect(clone.textContent).toContain("40%");
  });
});

const STRUCTURED: StructuredResume = normalizeStructuredResume({
  full_name: "Dana Okafor",
  headline: "Fashion Designer",
  location: "New York, NY, USA",
  email: "dana@example.com",
  phone: "+1 415 555 0100",
  linkedin: "www.linkedin.com/in/dana-okafor",
  github: "",
  portfolio: "danaokafor.myportfolio.com/my-work",
  header_notes: ["U.S. Citizen", "Available to start Immediately"],
  summary: "Fashion design graduate.",
  skills: [],
  experience: [{ company: "North Line", role: "Assistant", dates: "", location: "Dubai, UAE", bullets: ["Managed sample tracking"] }],
  education: [],
  projects: [],
  extra_sections: [],
} as StructuredResume)!;

describe("header details on the résumé are shown, not dropped", () => {
  it("carries the headline, the portfolio link and the header notes", () => {
    const header = buildBlocksFromStructured(STRUCTURED, []).find((b) => b.type === "header");
    expect(header).toMatchObject({
      headline: "Fashion Designer",
      extras: ["danaokafor.myportfolio.com/my-work", "U.S. Citizen", "Available to start Immediately"],
    });
  });

  it("renders them on the paper", () => {
    const { container } = render(
      <AnalyzeLiveResumeBody
        extractedText={"Dana Okafor\nSUMMARY\nFashion design graduate."}
        structuredResume={STRUCTURED}
        bulletAnalysis={[]}
        activeCategory={null}
        rewriteEdits={{}}
        patchBulletRewrite={() => {}}
        patchPreviewLine={() => {}}
        previewLineOverrides={{}}
        presentationOnly
      />,
    );
    const text = container.textContent ?? "";
    for (const shown of ["Fashion Designer", "danaokafor.myportfolio.com/my-work", "U.S. Citizen", "Available to start Immediately"]) {
      expect(text, shown).toContain(shown);
    }
  });

  it("keeps a location in one piece", () => {
    expect(splitContactOnCommas("New York, NY, USA")).toEqual(["New York, NY, USA"]);
    const { container } = render(
      <AnalyzeLiveResumeBody
        extractedText={"Dana Okafor\nSUMMARY\nFashion design graduate."}
        structuredResume={STRUCTURED}
        bulletAnalysis={[]}
        activeCategory={null}
        rewriteEdits={{}}
        patchBulletRewrite={() => {}}
        patchPreviewLine={() => {}}
        previewLineOverrides={{}}
        presentationOnly
      />,
    );
    expect(container.textContent).toContain("New York, NY, USA");
  });

  it("still splits a line of contact items joined by commas", () => {
    expect(splitContactOnCommas("dana@example.com, +1 415 555 0100, linkedin.com/in/dana")).toEqual([
      "dana@example.com", "+1 415 555 0100", "linkedin.com/in/dana",
    ]);
  });

  it("an older scan without these fields shows no empty rows", () => {
    const legacy = normalizeStructuredResume({ ...STRUCTURED, headline: "", portfolio: undefined, header_notes: undefined } as StructuredResume)!;
    const header = buildBlocksFromStructured(legacy, []).find((b) => b.type === "header") as Record<string, unknown>;
    expect(header.headline).toBeUndefined();
    expect(header.extras).toBeUndefined();
  });
});

describe("skills groups read as lines of text, not shouted headings", () => {
  it("puts an all-capitals label in title case", async () => {
    const { skillGroupLabel } = await import("@/components/AnalyzeLiveResumeBody");
    expect(skillGroupLabel("CORE SKILLS")).toBe("Core Skills");
    expect(skillGroupLabel("ADDITIONAL STRENGTHS:")).toBe("Additional Strengths");
    expect(skillGroupLabel("TOOLS AND SOFTWARE")).toBe("Tools and Software");
  });

  it("leaves short all-capital words alone: they are names", async () => {
    const { skillGroupLabel } = await import("@/components/AnalyzeLiveResumeBody");
    expect(skillGroupLabel("AWS TOOLS")).toBe("AWS Tools");
    expect(skillGroupLabel("ML / AI")).toBe("ML / AI");
    expect(skillGroupLabel("UI & UX DESIGN")).toBe("UI & UX Design");
  });

  it("leaves a label the candidate already cased alone", async () => {
    const { skillGroupLabel } = await import("@/components/AnalyzeLiveResumeBody");
    expect(skillGroupLabel("Languages and Frameworks")).toBe("Languages and Frameworks");
    expect(skillGroupLabel("iOS")).toBe("iOS");
    expect(skillGroupLabel("")).toBe("");
  });

  it("uses it for the line the preview and the PDF show", () => {
    const withSkills = { ...STRUCTURED, skills: [{ category: "CORE SKILLS", items: ["Adobe Illustrator", "Excel"] }] };
    const lines = buildBlocksFromStructured(withSkills, []).flatMap((b) => (b.type === "paragraph" ? b.lines : []));
    expect(lines).toContain("Core Skills: Adobe Illustrator, Excel");
  });
});

describe("a phrase in a skills line does not start with a capital mid-sentence", () => {
  it("lowers the opener of a soft-skill phrase after the first item", async () => {
    const { joinSkillItems } = await import("@/components/AnalyzeLiveResumeBody");
    expect(joinSkillItems([
      "Strong attention to detail",
      "Highly organized and collaborative",
      "Quick learner in fast-paced environments",
      "Passion for performance-inspired fashion",
    ])).toBe("Strong attention to detail, highly organized and collaborative, quick learner in fast-paced environments, passion for performance-inspired fashion");
  });

  it("never lowers a tool, a product or a title-case item", async () => {
    const { joinSkillItems } = await import("@/components/AnalyzeLiveResumeBody");
    const items = ["Adobe Illustrator", "Python scripting", "Excel pivot tables", "Strong Organization and Time Management", "Miro", "AI Tools for Design Ideation", "Fast API"];
    expect(joinSkillItems(items)).toBe(items.join(", "));
  });

  it("treats the plain heading SKILLS as the skills section", () => {
    const withSkills = { ...STRUCTURED, skills: [{ category: "CORE SKILLS", items: ["Adobe Illustrator", "Excel"] }, { category: "Tools", items: ["Miro"] }] };
    const { container } = render(
      <AnalyzeLiveResumeBody
        extractedText={"Dana Okafor\nSUMMARY\nFashion design graduate."}
        structuredResume={withSkills}
        bulletAnalysis={[]}
        activeCategory={null}
        rewriteEdits={{}}
        patchBulletRewrite={() => {}}
        patchPreviewLine={() => {}}
        previewLineOverrides={{}}
        presentationOnly
        fieldsEditable
        onFieldEdit={() => {}}
      />,
    );
    const rows = [...container.querySelectorAll<HTMLElement>('[data-field-path^="skills."]')];
    expect(rows).toHaveLength(2);
    // Wrapped lines tuck in under the label, and groups have air between them.
    expect(rows[0].style.textIndent).toBe("-1.2em");
    expect(rows[0].style.paddingLeft).toBe("1.2em");
    expect(rows[1].style.marginTop).not.toBe("");
    expect(rows[0].querySelector("strong")?.textContent).toBe("Core Skills:");
  });
});
