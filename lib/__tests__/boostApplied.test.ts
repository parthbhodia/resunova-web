/**
 * What an Optimize result becomes after accept / reject / edit, and what
 * "Use as my résumé" tells the server was kept.
 *
 * The server's tailoredText has every suggestion applied. The saved résumé's
 * structure is rebuilt from the `changes` we send, and the next Optimize run
 * picks its bullets from that structure, so the text and the changes must come
 * from one rule.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { acceptedBoostChanges, appliedBoostText, effectiveSuggested } from "@/lib/boostApplied";

const A = "Built a billing service for enterprise customers";
const A2 = "Built a Kafka-backed billing service for enterprise customers";
const B = "Led four engineers through a platform migration";
const B2 = "Led four engineers through a Kubernetes platform migration, cutting deploy time";
const base = (a: string, b: string) => `EXPERIENCE\n• ${a}\n• ${b}\n`;

const suggestions = [
  { original: A, suggested: A2, action_type: "rewrite" as const },
  { original: B, suggested: B2, action_type: "append" as const },
];
const tailored = base(A2, B2);

describe("appliedBoostText", () => {
  it("keeps every accepted suggestion", () => {
    expect(appliedBoostText(tailored, suggestions, [true, true], [])).toBe(tailored);
  });

  it("puts a rejected rewrite's original back", () => {
    expect(appliedBoostText(tailored, suggestions, [false, true], [])).toBe(base(A, B2));
  });

  it("puts a rejected append's original back instead of deleting the bullet", () => {
    // The old code replaced a rejected append with nothing, which removed the
    // bullet it had extended from the preview, the PDF and the saved résumé.
    const text = appliedBoostText(tailored, suggestions, [true, false], []);
    expect(text).toBe(base(A2, B));
    expect(text).toContain(B);
  });

  it("swaps in an edited draft", () => {
    const edit = "Built a Kafka billing service for 40 enterprise customers";
    expect(appliedBoostText(tailored, suggestions, [true, true], [edit])).toBe(base(edit, B2));
  });

  it("treats an emptied draft as no edit rather than deleting the bullet", () => {
    expect(appliedBoostText(tailored, suggestions, [true, true], ["   "])).toBe(tailored);
  });
});

describe("acceptedBoostChanges", () => {
  it("sends only the kept rewrites, with their edits", () => {
    const edit = "Built a Kafka billing service for 40 enterprise customers";
    expect(acceptedBoostChanges(suggestions, [true, false], [edit])).toEqual([
      { original: A, suggested: edit },
    ]);
  });

  it("sends nothing when nothing was kept", () => {
    expect(acceptedBoostChanges(suggestions, [false, false], [])).toEqual([]);
  });

  it("agrees with the text: every sent rewrite is in the text that is saved", () => {
    for (const accepted of [[true, true], [true, false], [false, true]]) {
      const drafts = ["Built a Kafka billing service for 40 enterprise customers"];
      const text = appliedBoostText(tailored, suggestions, accepted, drafts);
      for (const c of acceptedBoostChanges(suggestions, accepted, drafts)) {
        expect(text).toContain(c.suggested);
      }
    }
  });
});

describe("effectiveSuggested", () => {
  it("prefers a non-empty edit", () => {
    expect(effectiveSuggested(suggestions[0], " edited ")).toBe("edited");
    expect(effectiveSuggested(suggestions[0], "")).toBe(A2);
    expect(effectiveSuggested(suggestions[0], undefined)).toBe(A2);
  });
});

describe("BoostPanel wiring", () => {
  // BoostPanel has no mounted test, so a source pin holds the one line that
  // matters: without `changes`, the server cannot update the saved structure
  // and the next Optimize run picks from the pre-Optimize bullets.
  const src = readFileSync(join(__dirname, "..", "..", "components", "BoostPanel.tsx"), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/.*$/gm, "$1");

  it("sends the kept rewrites to use-resume", () => {
    const call = src.slice(src.indexOf('"/api/jobs/boost/use-resume"'));
    expect(call.slice(0, 600)).toMatch(/changes:\s*acceptedBoostChanges\(suggestions,\s*accepted,\s*drafts\)/);
  });

  it("builds the saved text with the shared rule", () => {
    expect(src).toMatch(/appliedBoostText\(result\.tailoredText,\s*suggestions,\s*accepted,\s*drafts\)/);
    expect(src).not.toMatch(/action_type === "append" \? ""/);
  });
});
