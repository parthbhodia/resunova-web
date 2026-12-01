import { describe, expect, it } from "vitest";
import {
  scoreColor,
  scoreLabel,
  severityColor,
  severityBg,
  guessIssueCategory,
  issueCategoryOf,
  issueResumeSection,
  bulletIndexForIssue,
  bulletIndexInResumeSection,
  formatExperienceTenureChip,
  flaggedBulletFixChip,
  alsoFixesNote,
  getBulletsForCategory,
} from "@/components/analyze/analyzeViewHelpers";
import { categoriesSharingRewrite } from "@/lib/analysisCategoryMatch";
import type { AnalysisResult } from "@/components/analyze/analyzeTypes";

// Characterization tests locking the behavior of the pure helpers extracted from
// AnalyzeResume in Slice 1 of the refactor (docs/ANALYZE_REFACTOR_PLAN.md).

describe("scoreColor / scoreLabel", () => {
  it("scoreColor thresholds", () => {
    expect(scoreColor(null)).toBe("var(--border)");
    expect(scoreColor(80)).toBe("var(--green)");
    expect(scoreColor(79)).toBe("var(--yellow)");
    expect(scoreColor(60)).toBe("var(--yellow)");
    expect(scoreColor(59)).toBe("var(--red)");
  });
  it("scoreLabel thresholds", () => {
    expect(scoreLabel(85)).toBe("Excellent");
    expect(scoreLabel(84)).toBe("Strong");
    expect(scoreLabel(70)).toBe("Strong");
    expect(scoreLabel(69)).toBe("Good");
    expect(scoreLabel(55)).toBe("Good");
    expect(scoreLabel(54)).toBe("Needs Work");
  });
});

describe("severity colors", () => {
  it("maps severity to color + bg", () => {
    expect(severityColor("high")).toBe("var(--red)");
    expect(severityColor("medium")).toBe("#f59e0b");
    expect(severityColor("low")).toBe("var(--accent)");
    expect(severityBg("high")).toBe("rgba(248,113,113,0.12)");
    expect(severityBg("low")).toBe("rgba(99,102,241,0.12)");
  });
});

describe("guessIssueCategory / issueCategoryOf", () => {
  it("maps issue text to a category by keyword", () => {
    expect(guessIssueCategory("Bullets are missing metrics")).toBe("quantification");
    expect(guessIssueCategory("Too much passive voice")).toBe("languageQuality");
    expect(guessIssueCategory("Not ATS friendly for scanning")).toBe("atsCompatibility");
    expect(guessIssueCategory("Responsible for daily tasks")).toBe("achievementQuality");
    expect(guessIssueCategory("nothing recognizable here zzz")).toBeNull();
  });
  it("issueCategoryOf trusts an explicit backend category over the heuristic", () => {
    const issue = {
      issue: "missing metrics everywhere",   // heuristic would say quantification
      severity: "high" as const,
      whyItMatters: "",
      suggestion: "",
      category: "readability" as keyof AnalysisResult["categoryScores"],
    };
    expect(issueCategoryOf(issue)).toBe("readability");
  });
  it("issueCategoryOf falls back to the heuristic when no category is set", () => {
    const issue = {
      issue: "Bullets lack quantification",
      severity: "low" as const,
      whyItMatters: "",
      suggestion: "",
    };
    expect(issueCategoryOf(issue)).toBe("quantification");
  });
  it("maps a first-person project bullet to language, and missing metrics to quantification", () => {
    expect(guessIssueCategory("First-person pronoun in project bullet")).toBe("languageQuality");
    expect(guessIssueCategory("Majority of experience bullets lack any metric or scale")).toBe("quantification");
  });
});

describe("issue jump targets", () => {
  it("names the résumé section the issue is about", () => {
    expect(issueResumeSection("First-person pronoun in project bullet")).toBe("projects");
    expect(issueResumeSection("Majority of experience bullets lack any metric")).toBe("experience");
    expect(issueResumeSection("Summary is too long")).toBe("summary");
    expect(issueResumeSection("Weak action verbs")).toBeNull();
  });
  it("finds the bullet quoted in the suggestion", () => {
    const bullets = [
      { originalBullet: "Built a pipeline that cut deploy time 40%." },
      { originalBullet: "I developed the onboarding flow for new hires." },
    ];
    expect(bulletIndexForIssue({
      issue: "First-person pronoun in project bullet",
      suggestion: "Remove 'I developed' and rephrase to owned action + result.",
    }, bullets)).toBe(1);
  });
  it("keeps section matches to bullets that actually live in that section", () => {
    const bullets = [
      { originalBullet: "I developed the onboarding flow for new hires." },
      { originalBullet: "Shipped a search index used by 10k customers." },
    ];
    expect(bulletIndexInResumeSection(bullets, [
      "Shipped a search index used by 10k customers.",
    ])).toEqual([1]);
  });
});

describe("formatExperienceTenureChip", () => {
  const base = { totalMonths: 0, totalYearsLabel: "3 yrs", roleCount: 0, datedRoleCount: 0, roles: [] };
  it("returns null with no summary or no roles", () => {
    expect(formatExperienceTenureChip(undefined)).toBeNull();
    expect(formatExperienceTenureChip({ ...base })).toBeNull();
  });
  it("labels undated roles", () => {
    expect(formatExperienceTenureChip({ ...base, roleCount: 1, datedRoleCount: 0 }))
      .toBe("1 role · dates not parsed");
    expect(formatExperienceTenureChip({ ...base, roleCount: 3, datedRoleCount: 0 }))
      .toBe("3 roles · dates not parsed");
  });
  it("shows tenure label when roles are dated", () => {
    expect(formatExperienceTenureChip({ ...base, totalYearsLabel: "5 yrs", roleCount: 2, datedRoleCount: 2 }))
      .toBe("5 yrs · 2 roles");
  });
});

describe("flaggedBulletFixChip", () => {
  it("prioritizes proofreading for micro-edits", () => {
    expect(flaggedBulletFixChip("achievementQuality", true)).toBe("Proofreading");
  });
  it("falls back to Fix with no category", () => {
    expect(flaggedBulletFixChip(null, false)).toBe("Fix");
  });
  it("uses the category label", () => {
    expect(flaggedBulletFixChip("quantification", false)).toBe("Quantification");
  });
});

describe("getBulletsForCategory", () => {
  it("filters bullets to those belonging to the category", () => {
    const bullets: AnalysisResult["bulletAnalysis"] = [
      { originalBullet: "a", score: 40, issues: [], improvedBullet: "", primaryCategory: "quantification", issueCategories: ["quantification"] },
      { originalBullet: "b", score: 90, issues: [], improvedBullet: "", primaryCategory: "readability", issueCategories: ["readability"] },
    ];
    const out = getBulletsForCategory("quantification", bullets);
    expect(out).toHaveLength(1);
    expect(out[0].originalBullet).toBe("a");
  });
});

// ── One rewrite filed under two lists ───────────────────────────────────────
//
// A line weak in both numbers and opening used to carry two different
// rewrites, one under each category, and only one can be applied. The scan now
// files one rewrite under each category it fixes; the card says which other
// list the same rewrite clears.
describe("a rewrite filed under two lists", () => {
  const LED = "Led collection planning from concept to launch for [X] seasonal lines.";
  const OWNED = "Owned collection planning from concept to launch, delivering [N] styles.";
  const line = (rewrites: Record<string, string>, listed: string[]) => ({
    originalBullet: "Assisted in collection planning from concept through sampling and launch",
    improvedBullet: LED,
    categoryRewrites: rewrites,
    issueCategories: listed,
    primaryCategory: "achievementQuality",
    score: 30,
  });
  const both = ["achievementQuality", "quantification"];

  it("names the other list when the same rewrite is filed under both", () => {
    const bullet = line({ quantification: LED, achievementQuality: LED }, both);
    expect(categoriesSharingRewrite(bullet, "quantification", LED)).toEqual(["achievementQuality"]);
    expect(categoriesSharingRewrite(bullet, "achievementQuality", LED)).toEqual(["quantification"]);
  });

  it("says nothing when the other list holds a different rewrite", () => {
    const bullet = line({ quantification: LED, achievementQuality: OWNED }, both);
    expect(categoriesSharingRewrite(bullet, "quantification", LED)).toEqual([]);
    expect(categoriesSharingRewrite(bullet, "achievementQuality", OWNED)).toEqual([]);
  });

  it("says nothing about a list the line is not in", () => {
    const bullet = line({ quantification: LED, achievementQuality: LED }, ["quantification"]);
    expect(categoriesSharingRewrite(bullet, "quantification", LED)).toEqual([]);
  });

  it("says nothing when the line has one rewrite under one list", () => {
    const bullet = line({ quantification: LED }, both);
    expect(categoriesSharingRewrite(bullet, "quantification", LED)).toEqual([]);
  });

  it("treats spacing alone as the same rewrite", () => {
    const bullet = line({ quantification: LED, achievementQuality: `  ${LED.replace(" for ", "  for ")} ` }, both);
    expect(categoriesSharingRewrite(bullet, "quantification", LED)).toEqual(["achievementQuality"]);
  });

  it("treats spacing on the shown rewrite as the same rewrite too", () => {
    const bullet = line({ quantification: LED, achievementQuality: LED }, both);
    const shown = `  ${LED.replace(" for ", "  for ")} `;
    expect(categoriesSharingRewrite(bullet, "quantification", shown)).toEqual(["achievementQuality"]);
  });

  it("does not name the list the card is under, or an empty rewrite", () => {
    const bullet = line({ quantification: LED, achievementQuality: LED }, both);
    expect(categoriesSharingRewrite(bullet, "quantification", "")).toEqual([]);
    expect(categoriesSharingRewrite(bullet, "quantification", LED)).not.toContain("quantification");
  });

  it("does not match one empty rewrite with another", () => {
    // Nothing is shown and the other list holds only spaces: no shared fix.
    const bullet = line({ quantification: "", achievementQuality: "   " }, both);
    expect(categoriesSharingRewrite(bullet, "quantification", "")).toEqual([]);
    expect(categoriesSharingRewrite(bullet, "quantification", "  ")).toEqual([]);
  });

  it("copes with a line that has no rewrites or no list of categories", () => {
    const bare = { originalBullet: "x", score: 30 };
    expect(categoriesSharingRewrite(bare, "quantification", LED)).toEqual([]);
  });

  it("writes the note in words a person reads", () => {
    expect(alsoFixesNote([])).toBe("");
    expect(alsoFixesNote(["achievementQuality"])).toBe("Also fixes Achievement.");
    expect(alsoFixesNote(["quantification"])).toBe("Also fixes Quantification.");
    expect(alsoFixesNote(["achievementQuality", "readability"])).toBe("Also fixes Achievement and Readability.");
    expect(alsoFixesNote(["achievementQuality", "readability", "languageQuality"]))
      .toBe("Also fixes Achievement, Readability and Language.");
    expect(alsoFixesNote(["not-a-category"])).toBe("");
  });
});
