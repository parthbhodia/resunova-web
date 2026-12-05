import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fireEvent, render, screen } from "@testing-library/react";
import { TailorWorkQueue, isFieldRow } from "@/components/tailor/TailorWorkQueue";
import type { QueueItem } from "@/lib/tailorWorkQueue";

const row = (over: Partial<QueueItem>): QueueItem => ({
  id: `contextual:${over.name}`, name: "x", kind: "contextual", status: "queued", detail: "", ...over,
});
const field = row({ name: "clinical and administrative workflows", reqType: "domain_knowledge" });
const untyped = row({ name: "advertisers" });
const soft = row({ name: "communication", reqType: "soft_skill" });
const keyword: QueueItem = { id: "keyword:k", name: "Kubernetes", kind: "keyword", status: "queued", detail: "" };

describe("which context rows Improve selected can take", () => {
  it("is a typed domain-knowledge row only", () => {
    expect(isFieldRow(field)).toBe(true);
    expect(isFieldRow(untyped)).toBe(false);
    expect(isFieldRow(soft)).toBe(false);
    expect(isFieldRow(keyword)).toBe(false);
    expect(isFieldRow({ ...field, status: "applied" })).toBe(false);
  });

  it("can be ticked and sent, but the default pass never takes it", () => {
    const onFixSelected = vi.fn();
    const onFixAll = vi.fn();
    render(
      <TailorWorkQueue items={[keyword, field, untyped, soft]} onFixAll={onFixAll} onFixSelected={onFixSelected} />,
    );
    expect(screen.queryByRole("checkbox", { name: /advertisers/ })).toBeNull();
    expect(screen.queryByRole("checkbox", { name: /communication/ })).toBeNull();
    fireEvent.click(screen.getByRole("checkbox", { name: /clinical and administrative workflows/ }));
    const button = screen.getAllByRole("button").find((b) => /Improve selected/.test(b.textContent ?? ""));
    expect(button).toBeTruthy();
    fireEvent.click(button!);
    expect(onFixSelected).toHaveBeenCalledWith([expect.objectContaining({ name: field.name })]);
  });
});

describe("the bulk pass wiring", () => {
  const src = readFileSync(join(process.cwd(), "components/ResumeBuilder.tsx"), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const pass = src.slice(src.indexOf("const fixEverything = useCallback"));

  it("sends each selected row's kind and type", () => {
    expect(pass).toContain("gap_kind: row.kind");
    expect(pass).toContain("gap_type: row.reqType");
    expect(src).toContain("fixEverything(new Set(items.map((item) => item.name)), items)");
  });

  it("writes the summary sentence and leaves that row's bullets alone", () => {
    expect(pass).toContain("splitSummarySuggestion(all)");
    expect(pass).toContain("summaryLine && autoApply ? []");
    expect(pass).toContain("appendSummarySentence(summaryNow, sentence)");
    expect(pass.indexOf("autoApply && summaryLine")).toBeLessThan(pass.indexOf("applyGapFixesRef.current("));
  });
});
