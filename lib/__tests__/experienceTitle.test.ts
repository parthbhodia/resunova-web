import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { applyFieldOverridesToStructured } from "@/lib/resumeBulletMatch";
import {
  applyHeaderLineToExperience,
  attachAggressiveRoleTitle,
  defensibleRoleTitle,
  postingCoreTitle,
  titleChangeVerdict,
  titleKeptReason,
  effectiveExperienceRole,
  experienceHeaderLine,
  pickExperienceIndex,
  titlesEqual,
  type RoleTitleSuggestion,
} from "@/lib/experienceTitle";

const exp = (
  role: string,
  company = "Acme",
  extra: { location?: string; dates?: string; bullets?: string[] } = {},
) => ({
  role,
  company,
  location: extra.location ?? "NY",
  dates: extra.dates ?? "2022 – Present",
  bullets: extra.bullets ?? ["Built the API."],
});

describe("experienceHeaderLine", () => {
  it("joins non-empty pieces with pipes, matching the preview", () => {
    expect(experienceHeaderLine(exp("Software Engineer"))).toBe(
      "Software Engineer | Acme | NY | 2022 – Present",
    );
  });
});

describe("applyHeaderLineToExperience", () => {
  it("a single segment is a title-only edit", () => {
    const row = exp("Software Engineer");
    applyHeaderLineToExperience(row, "Senior Fullstack Engineer");
    expect(row.role).toBe("Senior Fullstack Engineer");
    expect(row.company).toBe("Acme");
    expect(row.dates).toBe("2022 – Present");
  });

  it("parses a full header back onto the row", () => {
    const row = exp("Dev");
    applyHeaderLineToExperience(row, "Platform Engineer | Globex | Austin | 2020 – 2024");
    expect(row).toMatchObject({
      role: "Platform Engineer",
      company: "Globex",
      location: "Austin",
      dates: "2020 – 2024",
    });
  });
});

describe("which titles may change", () => {
  const POSTING = "Software Development Engineer II, Special Projects";

  it("reduces a posting title to the job: no level, no team", () => {
    expect(postingCoreTitle(POSTING)).toBe("Software Development Engineer");
    expect(postingCoreTitle("Senior Data Analyst - Growth")).toBe("Data Analyst");
    expect(postingCoreTitle("Staff Engineer (Payments)")).toBe("Engineer");
  });

  it("never copies the posting's level or team, and keeps the person's own level", () => {
    expect(defensibleRoleTitle("Senior Fullstack Developer", POSTING))
      .toBe("Senior Software Development Engineer");
    expect(defensibleRoleTitle("Software Developer", POSTING))
      .toBe("Software Development Engineer");
    expect(defensibleRoleTitle("Software Engineer II", "Senior Backend Engineer, Ads"))
      .toBe("Backend Engineer II");
    // A level the person never held is not handed to them.
    expect(defensibleRoleTitle("Software Engineer", "Senior Fullstack Engineer"))
      .toBe("Fullstack Engineer");
  });

  it("never renames a research, teaching, student or intern role", () => {
    for (const role of [
      "Research Assistant – Software Developer",
      "Software Engineering Intern",
      "Graduate Assistant",
      "Student Developer",
      "Teaching Assistant",
    ]) {
      expect(titleChangeVerdict(role, POSTING)).toEqual({ ok: false, reason: "training_role" });
    }
    expect(defensibleRoleTitle("Software Engineering Intern", "Staff Engineer")).toBeNull();
  });

  it("refuses a different kind of job", () => {
    expect(titleChangeVerdict("Data Analyst", POSTING)).toEqual({ ok: false, reason: "different_job" });
    expect(titleChangeVerdict("Product Designer", POSTING)).toEqual({ ok: false, reason: "different_job" });
    expect(titleChangeVerdict("Nurse", "Registered Nurse")).toEqual({ ok: true, title: "Registered Nurse" });
  });

  it("needs one more shared word when the role word is a broad one", () => {
    expect(defensibleRoleTitle("Product Manager", "Engineering Manager")).toBeNull();
    expect(defensibleRoleTitle("Product Manager", "Senior Product Manager, Growth")).toBeNull(); // same title once the level is dropped
    expect(defensibleRoleTitle("Product Manager", "Technical Product Manager")).toBe("Technical Product Manager");
    expect(defensibleRoleTitle("Business Analyst", "Data Analyst")).toBeNull();
  });

  it("refuses a no-op", () => {
    expect(defensibleRoleTitle("Software Engineer", "software engineer")).toBeNull();
    expect(titleChangeVerdict("Software Engineer", "Software Engineer II, Maps")).toEqual({ ok: false, reason: "same" });
  });

  it("explains a kept title in one line, and says nothing when the title can change", () => {
    expect(titleKeptReason("Research Assistant – Software Developer", POSTING))
      .toBe("Title kept: a research, student or intern role is never renamed to match a posting.");
    expect(titleKeptReason("Data Analyst", POSTING))
      .toBe("Title kept: Data Analyst and Software Development Engineer are different kinds of job.");
    expect(titleKeptReason("Software Developer", POSTING)).toBe("");
  });
});

describe("pickExperienceIndex", () => {
  const rows = [exp("Software Engineer", "Acme"), exp("Analyst", "Globex")];

  it("prefers the employer the rewrite sat under", () => {
    expect(pickExperienceIndex(rows, { employer: "Globex" })).toBe(1);
  });

  it("falls back to the role whose title overlaps the posting", () => {
    expect(pickExperienceIndex(rows, { jdTitle: "Senior Software Engineer" })).toBe(0);
  });

  it("returns 0 (most recent) when nothing else matches", () => {
    expect(pickExperienceIndex(rows)).toBe(0);
  });
});

describe("attachAggressiveRoleTitle", () => {
  const rows = [exp("Software Engineer", "Acme")];
  const sug = (over: RoleTitleSuggestion = {}): RoleTitleSuggestion => ({ employer: "Acme", ...over });

  it("never fills in the posting's title for a suggestion that came without one", () => {
    for (const mode of ["aggressive", "honest", null, undefined, "yolo"]) {
      const out = attachAggressiveRoleTitle([sug()], rows, "Senior Fullstack Engineer", mode);
      expect(out[0].suggested_role).toBeUndefined();
    }
  });

  it("field case: one bulk pass over three jobs proposes no title at all", () => {
    // 2026-12-05. Every job on a real résumé came back titled "Software
    // Development Engineer II, Special Projects" after "Improve selected (9)".
    const jobs = [
      exp("Senior Fullstack Developer", "Eccalon LLC"),
      exp("Research Assistant – Software Developer", "University of Maryland, Baltimore County"),
      exp("Software Developer", "Tata Communications Ltd."),
    ];
    const out = attachAggressiveRoleTitle(
      jobs.map((j): RoleTitleSuggestion => ({ employer: j.company })),
      jobs,
      "Software Development Engineer II, Special Projects",
      "aggressive",
    );
    expect(out.map((s) => s.suggested_role)).toEqual([undefined, undefined, undefined]);
  });

  it("keeps a writer-proposed title only on the closest role, in the allowed form", () => {
    const jobs = [
      exp("Senior Fullstack Developer", "Eccalon LLC"),
      exp("Research Assistant – Software Developer", "UMBC"),
      exp("Software Developer", "Tata Communications Ltd."),
    ];
    const proposed = "Software Development Engineer II, Special Projects";
    const out = attachAggressiveRoleTitle(
      jobs.map((j): RoleTitleSuggestion => ({ employer: j.company, suggested_role: proposed })),
      jobs,
      proposed,
      "aggressive",
    );
    const offered = out.filter((s) => s.suggested_role);
    expect(offered).toHaveLength(1);
    expect(out[0].suggested_role).toBe("Senior Software Development Engineer");
    expect(offered[0].suggested_role).not.toMatch(/II|Special Projects/);
    expect(out[1].suggested_role).toBeUndefined(); // the research role
  });

  it("strips a model-supplied title in honest mode", () => {
    const out = attachAggressiveRoleTitle(
      [sug({ suggested_role: "Senior Fullstack Engineer" })],
      rows,
      "Senior Fullstack Engineer",
      "honest",
    );
    expect(out[0].suggested_role).toBeUndefined();
  });

  it("keeps a defensible model-supplied title", () => {
    const out = attachAggressiveRoleTitle(
      [sug({ suggested_role: "Full Stack Engineer" })],
      rows,
      "Senior Fullstack Engineer",
      "aggressive",
    );
    expect(out[0]).toMatchObject({ suggested_role: "Full Stack Engineer", original_role: "Software Engineer" });
  });

  it("drops a title for an intern role", () => {
    const intern = [exp("Software Engineering Intern", "Acme")];
    const out = attachAggressiveRoleTitle(
      [sug({ suggested_role: "Staff Engineer" })],
      intern,
      "Staff Engineer",
      "aggressive",
    );
    expect(out[0].suggested_role).toBeUndefined();
  });
});

describe("applyFieldOverridesToStructured", () => {
  const structured = {
    experience: [exp("Software Engineer", "Acme", { bullets: ["Shipped the API."] })],
    projects: [],
  };

  it("writes exp.N.role onto the structured role the scorer reads", () => {
    const next = applyFieldOverridesToStructured(structured, {
      "exp.0.role": "Senior Fullstack Engineer",
    });
    expect(next.experience[0].role).toBe("Senior Fullstack Engineer");
    expect(next.experience[0].company).toBe("Acme");
    expect(next).not.toBe(structured);
  });

  it("parses exp.N.head into role (and the rest of the header)", () => {
    const next = applyFieldOverridesToStructured(structured, {
      "exp.0.head": "Platform Engineer | Globex | Austin | 2021 – 2023",
    });
    expect(next.experience[0]).toMatchObject({
      role: "Platform Engineer",
      company: "Globex",
      location: "Austin",
      dates: "2021 – 2023",
    });
  });

  it("still writes bullet overrides", () => {
    const next = applyFieldOverridesToStructured(structured, {
      "exp.0.bullets.0": "Shipped the API on Kubernetes.",
    });
    expect(next.experience[0].bullets[0]).toBe("Shipped the API on Kubernetes.");
    expect(next.experience[0].role).toBe("Software Engineer");
  });
});

describe("effectiveExperienceRole", () => {
  it("prefers the role override, then the head's first segment", () => {
    const row = exp("Old");
    expect(effectiveExperienceRole(row, 0, { "exp.0.role": "New" })).toBe("New");
    expect(effectiveExperienceRole(row, 0, { "exp.0.head": "Head Title | Acme" })).toBe("Head Title");
    expect(effectiveExperienceRole(row, 0, {})).toBe("Old");
  });
});

describe("titlesEqual", () => {
  it("folds punctuation and case", () => {
    expect(titlesEqual("Sr. Software Engineer", "sr software engineer")).toBe(true);
    expect(titlesEqual("Engineer", "Analyst")).toBe(false);
  });
});

describe("only a ticked box changes a job title (source pin)", () => {
  // ResumeBuilder is ~7,000 lines and mounted by no unit test, so the rule
  // that bulk and automatic passes never retitle is held on its source.
  const src = readFileSync("components/ResumeBuilder.tsx", "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

  it("retitles inside applyGapFixes only when the caller passes allowRetitle", () => {
    expect(src).toContain("for (const s of opts?.allowRetitle ? draftedItems : [])");
  });

  it("passes allowRetitle from exactly one place: the one-fix picker", () => {
    expect(src.match(/allowRetitle: true/g) ?? []).toHaveLength(1);
    const at = src.indexOf("allowRetitle: true");
    expect(src.lastIndexOf("const applyFixSuggestion", at)).toBeGreaterThan(src.lastIndexOf("useCallback(", at) - 60);
  });
});
