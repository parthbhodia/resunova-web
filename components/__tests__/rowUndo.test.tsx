import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fireEvent, render, screen } from "@testing-library/react";
import { TailorWorkQueue } from "@/components/tailor/TailorWorkQueue";
import type { QueueItem } from "@/lib/tailorWorkQueue";

const title: QueueItem = {
  id: "qualification:job title", name: "Job title", kind: "qualification", status: "applied",
  detail: "Your title vs the posting's.",
};

function renderRow(undo: (() => void) | null) {
  return render(
    <TailorWorkQueue
      items={[title]}
      appliedChangeFor={() => ({ before: "Research Assistant – Software Developer", after: "Senior Fullstack Developer" })}
      undoFor={() => undo}
    />,
  );
}

describe("an applied row can be undone where it is", () => {
  it("shows the title change and undoes it in two steps", () => {
    const undo = vi.fn();
    renderRow(undo);
    fireEvent.click(screen.getByText("What changed"));
    expect(screen.getByText(/Research Assistant – Software Developer/)).toBeTruthy();
    expect(screen.queryByText(/A later fix rewrote/)).toBeNull();
    fireEvent.click(screen.getByText("Undo this change"));
    expect(undo).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Undo it"));
    expect(undo).toHaveBeenCalledTimes(1);
  });

  it("can be called off", () => {
    const undo = vi.fn();
    renderRow(undo);
    fireEvent.click(screen.getByText("What changed"));
    fireEvent.click(screen.getByText("Undo this change"));
    fireEvent.click(screen.getByText("Keep it"));
    expect(undo).not.toHaveBeenCalled();
    expect(screen.getByText("Undo this change")).toBeTruthy();
  });

  it("offers nothing when there is no change to undo", () => {
    renderRow(null);
    fireEvent.click(screen.getByText("What changed"));
    expect(screen.queryByText("Undo this change")).toBeNull();
  });
});

describe("wiring", () => {
  const strip = (f: string) => readFileSync(join(process.cwd(), f), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

  it("reads a title, summary or Skills change from the change list, not as a missing bullet", () => {
    const panel = strip("components/tailor/TailorQueuePanel.tsx");
    expect(panel).toContain('c.kind !== "fix" && c.kind !== "edit"');
    expect(panel).toContain("undoFor={undoFor}");
  });

  it("puts the original title back when the résumé holds another", () => {
    const b = strip("components/ResumeBuilder.tsx");
    const undo = b.slice(b.indexOf("const undoResumeChange = useCallback"));
    expect(undo).toContain("if (original && !titlesEqual(original, stored)) next[`exp.${index}.role`] = original;");
  });
});
