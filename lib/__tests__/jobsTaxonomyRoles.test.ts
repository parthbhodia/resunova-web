import { describe, expect, it } from "vitest";
import { ROLE_SUGGESTIONS, matchRoleSuggestions, rolesFromResume, rolesToSave } from "@/lib/jobsTaxonomy";

/**
 * Field report, 2026-12-01: a fashion designer could not find her role on the
 * job cards. Every preset was a software or data role, so "fashion designer"
 * matched nothing and the menu read as "no such role".
 */
describe("role presets", () => {
  it("offers a role outside software for the search that found nothing", () => {
    const labels = matchRoleSuggestions("fashion designer").map((r) => r.label);
    expect(labels[0]).toBe("Fashion / Apparel Designer");
  });

  it.each([
    ["fashion", "Fashion / Apparel Designer"],
    ["nurse", "Registered Nurse"],
    ["accountant", "Accountant"],
    ["teacher", "Teacher / Educator"],
    ["paralegal", "Paralegal / Attorney"],
    ["graphic", "Graphic Designer"],
  ])("finds a preset for %s", (typed, label) => {
    expect(matchRoleSuggestions(typed).map((r) => r.label)).toContain(label);
  });

  it("keeps every preset distinct and searchable by title", () => {
    const labels = ROLE_SUGGESTIONS.map((r) => r.label.toLowerCase());
    expect(new Set(labels).size).toBe(labels.length);
    for (const role of ROLE_SUGGESTIONS) {
      expect(role.titleTerms.length, role.label).toBeGreaterThan(0);
      // A term is matched inside lower-cased titles.
      for (const term of role.titleTerms) expect(term, role.label).toBe(term.toLowerCase());
    }
  });

  it("still leads with the general starting set when nothing is typed", () => {
    expect(matchRoleSuggestions("", 3).map((r) => r.label)).toEqual(
      ROLE_SUGGESTIONS.slice(0, 3).map((r) => r.label),
    );
  });
});

describe("rolesFromResume", () => {
  it("offers the person's own titles, headline first, once each", () => {
    expect(
      rolesFromResume({
        headline: "Fashion Designer",
        experience: [{ role: "Assistant Designer" }, { role: "fashion designer" }, { role: "Design Intern" }],
      }),
    ).toEqual(["Fashion Designer", "Assistant Designer", "Design Intern"]);
  });

  it("leaves out a headline that is a sentence, not a title", () => {
    expect(
      rolesFromResume({
        headline: "Creative professional with five years of experience across womenswear and accessories",
        experience: [{ role: "Assistant Designer" }],
      }),
    ).toEqual(["Assistant Designer"]);
  });

  it("stops at the limit and tolerates missing fields", () => {
    const experience = ["A", "B", "C", "D", "E", "F"].map((role) => ({ role }));
    expect(rolesFromResume({ experience })).toHaveLength(4);
    expect(rolesFromResume({ experience }, 2)).toEqual(["A", "B"]);
    expect(rolesFromResume(null)).toEqual([]);
    expect(rolesFromResume({ headline: "  ", experience: [{ role: null }, {}] })).toEqual([]);
  });
});

describe("rolesToSave", () => {
  // The API checks each saved role as plain text inside a job title
  // (_title_matches_roles in resunova-api routes/jobs.py).
  const matchesATitle = (role: string, title: string) => title.toLowerCase().includes(role.toLowerCase());

  it("saves a preset as title words a real title contains", () => {
    const saved = rolesToSave(["Fashion / Apparel Designer"]);
    expect(saved).toEqual(["fashion designer", "apparel designer", "technical designer"]);
    expect(saved.some((r) => matchesATitle(r, "Senior Fashion Designer, Womenswear"))).toBe(true);
    expect(matchesATitle("Fashion / Apparel Designer", "Senior Fashion Designer, Womenswear")).toBe(false);
  });

  it("does the same for the older slash presets", () => {
    expect(rolesToSave(["DevOps / SRE"]).some((r) => matchesATitle(r, "Site Reliability Engineer"))).toBe(true);
  });

  it("keeps a typed role as typed, and drops repeats", () => {
    expect(rolesToSave(["Pastry Chef", "pastry chef", "Registered Nurse"])).toEqual([
      "Pastry Chef", "registered nurse", "nurse",
    ]);
    expect(rolesToSave(["Registered Nurse"]).some((r) => matchesATitle(r, "Marketing Intern"))).toBe(false);
  });
});
