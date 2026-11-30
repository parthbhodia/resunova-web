/**
 * What a person sees of the counted score: the chip beside the résumé and the
 * list of checks behind each category.
 *
 * The chip used to read "Est. 61 -> ~66" beside an "Update score" button that
 * ran a model over the résumé again and often came back flat or lower. The
 * score is counted from the text now, so the chip shows the exact pair and
 * there is no button.
 */
import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { ScoreChangeChip } from "@/components/AnnotatedResumePanel";
import CategoryChecks from "@/components/analyze/CategoryChecks";
import type { ScoreCheck } from "@/lib/countedScore";

describe("the score chip", () => {
  it("shows the exact pair as a score, not as an estimate", () => {
    render(<ScoreChangeChip estimate={{ current: 71, projected: 78, resolvedCount: 2, exact: true }} />);
    const chip = screen.getByTestId("score-change-chip");
    expect(chip).toHaveTextContent("Score 71 → 78");
    expect(chip).not.toHaveTextContent(/est/i);
    expect(chip).not.toHaveTextContent("~");
    expect(chip.getAttribute("data-exact")).toBe("true");
  });

  it("says the exact score is what a save stores and that it uses no scan", () => {
    render(<ScoreChangeChip estimate={{ current: 71, projected: 78, resolvedCount: 2, exact: true }} />);
    const title = screen.getByTestId("score-change-chip").getAttribute("title") ?? "";
    expect(title).toMatch(/saved with your edits/);
    expect(title).toMatch(/no scan/);
  });

  it("labels the fallback as an estimate, with the tilde", () => {
    render(<ScoreChangeChip estimate={{ current: 64, projected: 70, resolvedCount: 1 }} />);
    const chip = screen.getByTestId("score-change-chip");
    expect(chip).toHaveTextContent("Est. 64 → ~70");
    expect(chip.getAttribute("data-exact")).toBe("false");
    expect(chip.getAttribute("title")).toMatch(/estimate/i);
  });

  it("never points at an Update score step", () => {
    for (const exact of [true, false]) {
      const { unmount } = render(<ScoreChangeChip estimate={{ current: 64, projected: 70, resolvedCount: 1, exact }} />);
      const chip = screen.getByTestId("score-change-chip");
      expect(`${chip.textContent} ${chip.getAttribute("title")}`).not.toMatch(/update score/i);
      unmount();
    }
  });

  it("a fix that lowers the score is shown, in amber and not in red", () => {
    render(<ScoreChangeChip estimate={{ current: 71, projected: 66, resolvedCount: 1, exact: true }} />);
    const chip = screen.getByTestId("score-change-chip");
    expect(chip).toHaveTextContent("Score 71 → 66");
    expect(chip.getAttribute("style")).toContain("--amber-ink");
    expect(chip.getAttribute("style")).not.toContain("--red");
  });

  it("is green when the score went up and plain when it did not move", () => {
    const { rerender } = render(<ScoreChangeChip estimate={{ current: 71, projected: 78, resolvedCount: 1, exact: true }} />);
    expect(screen.getByTestId("score-change-chip").getAttribute("style")).toContain("--green-ink");
    rerender(<ScoreChangeChip estimate={{ current: 71, projected: 71, resolvedCount: 1, exact: true }} />);
    const style = screen.getByTestId("score-change-chip").getAttribute("style") ?? "";
    expect(style).not.toContain("--green-ink");
    expect(style).not.toContain("--amber-ink");
  });

  it("dims while the newest edit is still being counted", () => {
    const { rerender } = render(<ScoreChangeChip estimate={{ current: 71, projected: 78, resolvedCount: 1, exact: true, pending: true }} />);
    expect(screen.getByTestId("score-change-chip").getAttribute("style")).toMatch(/opacity:\s*0\.6/);
    rerender(<ScoreChangeChip estimate={{ current: 71, projected: 78, resolvedCount: 1, exact: true }} />);
    expect(screen.getByTestId("score-change-chip").getAttribute("style")).toMatch(/opacity:\s*1/);
  });

  it("is announced when it changes", () => {
    render(<ScoreChangeChip estimate={{ current: 71, projected: 78, resolvedCount: 1, exact: true }} />);
    expect(screen.getByTestId("score-change-chip").getAttribute("aria-live")).toBe("polite");
  });
});

const check = (over: Partial<ScoreCheck>): ScoreCheck => ({
  id: "metrics",
  category: "quantification",
  label: "Measurable results",
  passed: false,
  score: 50,
  found: 2,
  total: 5,
  target: 4,
  detail: "2 of 5 bullets state a measurable result. Aim for 4.",
  examples: ["Wrote pipelines for the pricing team", "Trained new analysts on the stack"],
  ...over,
});

describe("the checks behind a category", () => {
  it("renders nothing when there are none (a scan from before scores were counted)", () => {
    const { container } = render(<CategoryChecks checks={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("names each check, says in words whether it passed, and gives its sentence", () => {
    render(<CategoryChecks checks={[
      check({}),
      check({ id: "email", label: "Email address", passed: true, score: 100, detail: "An email address is present.", examples: [] }),
    ]} />);
    const rows = screen.getAllByRole("listitem").filter((li) => li.hasAttribute("data-check"));
    expect(rows).toHaveLength(2);
    const failing = rows.find((r) => r.getAttribute("data-check") === "metrics")!;
    const passing = rows.find((r) => r.getAttribute("data-check") === "email")!;
    expect(within(failing).getByText("Measurable results")).toBeInTheDocument();
    expect(within(failing).getByText("To fix")).toBeInTheDocument();
    expect(within(failing).getByText("2 of 5 bullets state a measurable result. Aim for 4.")).toBeInTheDocument();
    expect(within(passing).getByText("Passed")).toBeInTheDocument();
    expect(within(passing).getByText("An email address is present.")).toBeInTheDocument();
  });

  it("puts what needs doing first, whatever order it arrived in", () => {
    render(<CategoryChecks checks={[
      check({ id: "email", label: "Email address", passed: true, score: 100, examples: [] }),
      check({ id: "phone", label: "Phone number", passed: false, score: 0, examples: [] }),
      check({ id: "link", label: "LinkedIn or portfolio link", passed: true, score: 100, examples: [] }),
      check({ id: "clean_text", label: "Reads cleanly as text", passed: false, score: 0, examples: [] }),
    ]} />);
    const order = screen.getAllByRole("listitem").filter((li) => li.hasAttribute("data-check")).map((li) => li.getAttribute("data-check"));
    expect(order).toEqual(["phone", "clean_text", "email", "link"]);
  });

  it("shows the résumé's own failing lines under a failing check", () => {
    render(<CategoryChecks checks={[check({})]} />);
    expect(screen.getByText("Wrote pipelines for the pricing team")).toBeInTheDocument();
    expect(screen.getByText("Trained new analysts on the stack")).toBeInTheDocument();
  });

  it("shows no lines under a check that passed", () => {
    render(<CategoryChecks checks={[check({ passed: true, score: 100, examples: ["A line that should not be listed"] })]} />);
    expect(screen.queryByText("A line that should not be listed")).not.toBeInTheDocument();
  });

  it("does not rely on colour alone: the mark is hidden from a screen reader and the words carry it", () => {
    render(<CategoryChecks checks={[check({})]} />);
    const row = screen.getAllByRole("listitem").find((li) => li.hasAttribute("data-check"))!;
    expect(row.querySelector('[aria-hidden="true"]')).not.toBeNull();
    expect(within(row).getByText("To fix")).toBeInTheDocument();
    expect(row.getAttribute("data-passed")).toBe("false");
  });
});
