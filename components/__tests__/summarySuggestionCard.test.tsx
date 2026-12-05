import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fireEvent, render, screen } from "@testing-library/react";
import { TailorFixExpansion, isSummarySuggestion, type FixSuggestion } from "@/components/tailor/TailorFixExpansion";
import type { QueueItem } from "@/lib/tailorWorkQueue";

const row: QueueItem = {
  id: "contextual:healthcare workflows", name: "healthcare workflows",
  kind: "contextual", status: "queued", detail: "",
};
const SUMMARY = "Fullstack developer with 6 years building data-heavy web applications";
const summary: FixSuggestion = {
  id: "summary1", section: "summary", target: "summary", original: SUMMARY,
  suggested: `${SUMMARY}. Looking to bring this experience to healthcare workflows.`,
  added: "Looking to bring this experience to healthcare workflows.",
  reason: "Names the employer's field as where you want to take your experience.",
  priority: "high", risk_level: "low",
};
const bullet: FixSuggestion = {
  id: "gf1", section: "Work Experience", original: "Built backend services in Java.",
  suggested: "Built backend services in Java supporting healthcare workflows.",
  reason: "Adds the phrase.", priority: "high", risk_level: "high",
  unverified_terms: ["healthcare workflows"],
};

describe("the employer's field on a résumé from another field", () => {
  it("offers the summary sentence first and applies it as picked", () => {
    const onApply = vi.fn();
    render(
      <TailorFixExpansion
        item={row}
        state={{ phase: "ready", suggestions: [summary, bullet] }}
        onApply={onApply}
        onIgnore={() => undefined}
        onClose={() => undefined}
      />,
    );
    expect(screen.getByText("Your summary")).toBeTruthy();
    expect(screen.queryByText("Your bullet")).toBeNull();
    expect(screen.getByText("High risk")).toBeTruthy();
    fireEvent.click(screen.getByText("Add to résumé"));
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ id: "summary1", target: "summary" }), null);
  });

  it("reads only the server's own mark as a summary suggestion", () => {
    expect(isSummarySuggestion(summary)).toBe(true);
    expect(isSummarySuggestion(bullet)).toBe(false);
    // A section merely named "Summary" on an ordinary rewrite is not one.
    expect(isSummarySuggestion({ section: "summary" })).toBe(false);
  });
});

describe("ResumeBuilder wiring", () => {
  const src = readFileSync(join(process.cwd(), "components/ResumeBuilder.tsx"), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

  it("sends the row's kind with a fix request", () => {
    expect(src).toContain("gap_kind: item.kind");
  });

  it("writes a summary suggestion to the summary, never through the bullet path", () => {
    const apply = src.slice(src.indexOf("const applyFixSuggestion = useCallback"));
    const branch = apply.indexOf('=== "summary"');
    const bullets = apply.indexOf("applyGapFixesRef.current(");
    expect(branch).toBeGreaterThan(-1);
    expect(branch).toBeLessThan(bullets);
  });

  it("can take a summary sentence back", () => {
    expect(src).toContain('change.kind === "summary"');
    expect(src).toContain("withoutSummarySentence(");
  });
});
