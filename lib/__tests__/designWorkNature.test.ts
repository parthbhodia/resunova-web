import { describe, expect, it } from "vitest";
import { requirementNature } from "@/lib/tailorWorkQueue";

describe("design work is labelled Experience, not Skill", () => {
  it.each([
    "cloud/microservice architectures", "event-driven architecture", "system design",
    "Systems Design", "software architecture",
  ])("%s", (name) => {
    expect(requirementNature("technical_skill", "keyword", name)?.label).toBe("Experience");
  });

  it("leaves a real skill or tool alone", () => {
    expect(requirementNature("technical_skill", "keyword", "Kubernetes")?.label).toBe("Skill");
    expect(requirementNature("tool", "keyword", "Terraform")?.label).toBe("Tool");
    expect(requirementNature("technical_skill", "keyword", "architecture review board")?.label).toBe("Skill");
  });

  it("does not relabel a row of another type", () => {
    expect(requirementNature("domain_knowledge", "contextual", "software architecture")?.label)
      .toBe("Domain knowledge");
    expect(requirementNature("responsibility", "responsibility", "system design")?.label).toBe("Duty");
  });

  it("is unchanged without a name", () => {
    expect(requirementNature("technical_skill", "keyword")?.label).toBe("Skill");
  });
});
