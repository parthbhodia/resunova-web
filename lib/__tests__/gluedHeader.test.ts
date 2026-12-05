import { describe, expect, it } from "vitest";
import { repairGluedRole, titleFromGluedLine } from "@/lib/gluedHeader";
import { applyHeaderLineToExperience, effectiveExperienceRole } from "@/lib/experienceTitle";
import { normalizeStructuredResume } from "@/store/resumeAnalyzeStore";

// Verbatim from a saved Tailor run, 2026-12-05.
const GLUED = "Senior Fullstack Developer· University of Maryland, Baltimore CountyJan 2022 - Dec 2022";
const UMBC = "University of Maryland, Baltimore County";

describe("a header line saved glued together", () => {
  it("yields the title before the company", () => {
    expect(titleFromGluedLine(GLUED, UMBC)).toBe("Senior Fullstack Developer");
    expect(titleFromGluedLine("Fullstack Developer· Tata Communications Ltd.Jul 2018 - May 2021", "Tata Communications Ltd."))
      .toBe("Fullstack Developer");
  });

  it("leaves a line alone when it is not glued", () => {
    expect(titleFromGluedLine("Research Assistant – Software Developer", UMBC)).toBeNull();
    expect(titleFromGluedLine(`Engineer | ${UMBC} | 2022`, UMBC)).toBeNull();
    expect(titleFromGluedLine(GLUED, "")).toBeNull();
    expect(titleFromGluedLine(`${UMBC} Fellow`, UMBC)).toBeNull();
  });

  it("is applied as the title only, keeping company and dates", () => {
    const entry = { role: "Research Assistant – Software Developer", company: UMBC, dates: "Jan 2022 - Dec 2022" };
    applyHeaderLineToExperience(entry, GLUED);
    expect(entry).toEqual({ role: "Senior Fullstack Developer", company: UMBC, dates: "Jan 2022 - Dec 2022" });
  });

  it("is read as the title wherever the title is shown", () => {
    const entry = { role: "Research Assistant – Software Developer", company: UMBC };
    expect(effectiveExperienceRole(entry, 1, { "exp.1.head": GLUED })).toBe("Senior Fullstack Developer");
    expect(effectiveExperienceRole({ role: GLUED, company: UMBC } as { role: string }, 1)).toBe("Senior Fullstack Developer");
  });

  it("is repaired when a saved résumé loads", () => {
    const doc = normalizeStructuredResume({ experience: [{ role: GLUED, company: UMBC, bullets: [] }] } as never);
    expect(doc?.experience[0].role).toBe("Senior Fullstack Developer");
    const fine = { role: "Software Developer", company: "Tata Communications Ltd." };
    expect(repairGluedRole(fine)).toBe(fine);
  });
});
