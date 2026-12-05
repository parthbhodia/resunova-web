/**
 * The "Fix all N lines" card.
 *
 * Held here: the button names the lines it will send and sends them; nothing
 * is claimed that did not happen; a blank takes a number and only a number;
 * and the card is absent when there is nothing for it to do.
 */
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import FixEverythingCard, {
  BLANKS_SHOWN,
  CHECKS_SHOWN,
  FixLinesBar,
  FixResults,
  REFUSED_SHOWN,
  TOUCH_FIELD_FONT_PX,
  blankBoxWidthCh,
  figureBoxWidthCh,
  fixableLines,
  hasFixResults,
  type FixRunState,
} from "@/components/analyze/FixEverythingCard";
import type { BlankLine, CheckLine } from "@/lib/lineFixes";

const idle: FixRunState = { status: "idle" };

function show(over: Partial<React.ComponentProps<typeof FixEverythingCard>> = {}) {
  const onFix = vi.fn();
  const onFill = vi.fn();
  const onShow = vi.fn();
  const onCorrect = vi.fn();
  const onConfirm = vi.fn();
  const view = render(
    <FixEverythingCard
      linesToFix={9}
      run={idle}
      onFix={onFix}
      blanks={[]}
      onFill={onFill}
      onShow={onShow}
      checks={[]}
      onCorrect={onCorrect}
      onConfirm={onConfirm}
      {...over}
    />,
  );
  return { onFix, onFill, onShow, onCorrect, onConfirm, ...view };
}

/** Nothing written in: what every test about something else passes. */
const noChecks = { checks: [] as CheckLine[], onCorrect: () => {}, onConfirm: () => {} };
const check = (index: number, text: string, figures: string[]): CheckLine => ({ index, text, figures });

const blank = (index: number, text: string): BlankLine => ({ index, text });

describe("fixing the lines", () => {
  it("says how many lines lose points and offers to fix exactly that many", () => {
    const { onFix } = show({ linesToFix: 9 });
    expect(screen.getByText("9 lines still lose points")).toBeTruthy();
    const button = screen.getByRole("button", { name: "Fix all 9 lines" });
    fireEvent.click(button);
    expect(onFix).toHaveBeenCalledTimes(1);
  });

  it("uses the singular for one line", () => {
    show({ linesToFix: 1 });
    expect(screen.getByText("1 line still loses points")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Fix this line" })).toBeTruthy();
  });

  it("does not promise more lines than one request carries", () => {
    show({ linesToFix: 44 });
    expect(screen.getByText("44 lines still lose points")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Fix the first 30 lines" })).toBeTruthy();
  });

  it("cannot be pressed twice while the rewrites are being written", () => {
    const { onFix } = show({ run: { status: "working" } });
    const button = screen.getByTestId("fix-all-lines") as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.textContent).toBe("Rewriting…");
    fireEvent.click(button);
    expect(onFix).not.toHaveBeenCalled();
  });

  it("stays on screen while working even when the count is not known", () => {
    show({ linesToFix: null, run: { status: "working" } });
    expect(screen.getByTestId("fix-all-lines")).toBeTruthy();
  });

  it("says what the run wrote", () => {
    show({ linesToFix: 0, run: { status: "done", fixed: 8, refused: [] } });
    expect(screen.getByTestId("fix-outcome").textContent).toBe("Rewrote 8 lines.");
    expect(screen.queryByTestId("fix-refused")).toBeNull();
  });

  it("names a line no rewrite passed for, with what it needs, and does not offer the button for it", () => {
    show({
      linesToFix: 1,
      run: {
        status: "done",
        fixed: 8,
        refused: [{ text: "Responsible for the weekly report across 9 teams", needs: "Keep it between 6 and 40 words." }],
      },
    });
    expect(screen.getByTestId("fix-outcome").textContent).toBe("Rewrote 8 lines.");
    const block = screen.getByTestId("fix-refused");
    expect(block.textContent).toContain("1 line needs your own edit");
    const row = within(block).getByTestId("refused-row");
    expect(row.textContent).toContain("Responsible for the weekly report across 9 teams");
    expect(row.textContent).toContain("Keep it between 6 and 40 words.");
    // The one line left is the one the run just failed on: no button for it.
    expect(screen.queryByTestId("fix-all-lines")).toBeNull();
    expect(screen.queryByText("1 line still loses points")).toBeNull();
  });

  it("still offers the lines the last run did not reach, and only those", () => {
    show({
      linesToFix: 15,
      run: { status: "done", fixed: 30, refused: [{ text: "A line that was refused", needs: "" }] },
    });
    expect(screen.getByText("15 lines still lose points")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Fix all 14 lines" })).toBeTruthy();
    expect(screen.getByTestId("refused-row").textContent).toBe("A line that was refused");
  });

  it("lists a few refused lines and counts the rest", () => {
    const refused = Array.from({ length: REFUSED_SHOWN + 2 }, (_, i) => ({ text: `Refused line number ${i}`, needs: "" }));
    show({ linesToFix: refused.length, run: { status: "done", fixed: 0, refused } });
    expect(screen.getByTestId("fix-refused").textContent).toContain(`${REFUSED_SHOWN + 2} lines need your own edit`);
    expect(screen.getAllByTestId("refused-row")).toHaveLength(REFUSED_SHOWN);
    expect(screen.getByText("And 2 more.")).toBeTruthy();
    // Nothing was written, so nothing claims it was.
    expect(screen.queryByTestId("fix-outcome")).toBeNull();
  });

  it("says so when a run found nothing to rewrite", () => {
    show({ linesToFix: 0, run: { status: "done", fixed: 0, refused: [] } });
    expect(screen.getByTestId("fix-outcome").textContent).toBe("No line needed a rewrite.");
  });

  it("says why a run failed, and still offers the button", () => {
    show({ run: { status: "error", message: "We couldn't write the fixes just now. Try again." } });
    expect(screen.getByRole("alert").textContent).toBe("We couldn't write the fixes just now. Try again.");
    expect((screen.getByTestId("fix-all-lines") as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByTestId("fix-outcome")).toBeNull();
  });

  it("keeps the outcome on screen after the last line is fixed", () => {
    show({ linesToFix: 0, run: { status: "done", fixed: 9, refused: [] } });
    expect(screen.queryByTestId("fix-all-lines")).toBeNull();
    expect(screen.getByTestId("fix-outcome").textContent).toBe("Rewrote 9 lines.");
  });
});

describe("when there is nothing to do", () => {
  it.each([[0], [null]])("renders nothing for %s lines, no run and no blanks", (lines) => {
    const { container } = show({ linesToFix: lines });
    expect(container.firstChild).toBeNull();
  });
});

describe("filling in the numbers", () => {
  const blanks = [
    blank(4, "Cut load time by [X%] for the finance team."),
    blank(7, "Served [N] patients per shift."),
  ];

  it("lists each blank with the words around it and a box in its place", () => {
    show({ linesToFix: 0, blanks });
    expect(screen.getByText("2 numbers to fill in")).toBeTruthy();
    const rows = screen.getAllByTestId("blank-row");
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain("Cut load time by");
    expect(rows[0].textContent).toContain("for the finance team.");
    // The bracket itself is not printed: the box stands where it was.
    expect(rows[0].textContent).not.toContain("[X%]");
    expect((within(rows[0]).getByRole("textbox") as HTMLInputElement).placeholder).toBe("X%");
  });

  it("the box is the size of the blank, inside the sentence, not a full-width field", () => {
    // The app's base rule sets every input to width: 100%; without a width of
    // its own the box takes a line to itself and runs past the card's edge.
    show({ linesToFix: 0, blanks });
    const input = within(screen.getAllByTestId("blank-row")[0]).getByRole("textbox") as HTMLInputElement;
    expect(input.style.display).toBe("inline-block");
    expect(input.style.width).toBe(`${blankBoxWidthCh("X%")}ch`);
    expect(blankBoxWidthCh("X%")).toBe(6);
    expect(blankBoxWidthCh("N hours")).toBe(9);
    expect(blankBoxWidthCh("a very long hint inside")).toBe(14);
  });

  it("hands over the typed number for that line when Enter is pressed", () => {
    const { onFill } = show({ linesToFix: 0, blanks });
    const input = within(screen.getAllByTestId("blank-row")[1]).getByRole("textbox");
    fireEvent.change(input, { target: { value: "14" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onFill).toHaveBeenCalledTimes(1);
    expect(onFill).toHaveBeenCalledWith(7, "14");
  });

  it("hands it over when the person clicks away", () => {
    const { onFill } = show({ linesToFix: 0, blanks });
    const input = within(screen.getAllByTestId("blank-row")[0]).getByRole("textbox");
    fireEvent.change(input, { target: { value: "30" } });
    fireEvent.blur(input);
    expect(onFill).toHaveBeenCalledWith(4, "30");
  });

  it("takes nothing that holds no figure", () => {
    const { onFill } = show({ linesToFix: 0, blanks });
    const input = within(screen.getAllByTestId("blank-row")[0]).getByRole("textbox");
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.change(input, { target: { value: "a lot" } });
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.blur(input);
    expect(onFill).not.toHaveBeenCalled();
  });

  it("another key does not hand anything over", () => {
    const { onFill } = show({ linesToFix: 0, blanks });
    const input = within(screen.getAllByTestId("blank-row")[0]).getByRole("textbox");
    fireEvent.change(input, { target: { value: "30" } });
    fireEvent.keyDown(input, { key: "Tab" });
    expect(onFill).not.toHaveBeenCalled();
  });

  it("shows the line in the résumé when asked", () => {
    const { onShow } = show({ linesToFix: 0, blanks });
    fireEvent.click(within(screen.getAllByTestId("blank-row")[1]).getByRole("button", { name: "Show in résumé" }));
    expect(onShow).toHaveBeenCalledWith(7);
  });

  it("lists a few and counts the rest", () => {
    const many = Array.from({ length: BLANKS_SHOWN + 3 }, (_, i) => blank(i, `Handled [N] accounts in region ${i}.`));
    show({ linesToFix: 0, blanks: many });
    expect(screen.getByText(`${BLANKS_SHOWN + 3} numbers to fill in`)).toBeTruthy();
    expect(screen.getAllByTestId("blank-row")).toHaveLength(BLANKS_SHOWN);
    expect(screen.getByText("And 3 more after these.")).toBeTruthy();
  });

  it("uses the singular for one blank and for one more", () => {
    show({ linesToFix: 0, blanks: [blanks[0]] });
    expect(screen.getByText("1 number to fill in")).toBeTruthy();
  });

  it("sits under the button when there are lines to fix as well", () => {
    show({ linesToFix: 3, blanks });
    expect(screen.getByRole("button", { name: "Fix all 3 lines" })).toBeTruthy();
    expect(screen.getAllByTestId("blank-row")).toHaveLength(2);
  });
});

describe("on a narrow screen the two parts stand apart", () => {
  const refused = [{ text: "A line that was refused", needs: "Keep it between 6 and 40 words." }];

  it("how many lines the button can still help", () => {
    expect(fixableLines(9, idle)).toBe(9);
    expect(fixableLines(null, idle)).toBe(0);
    expect(fixableLines(9, { status: "working" })).toBe(9);
    expect(fixableLines(3, { status: "done", fixed: 6, refused })).toBe(2);
    expect(fixableLines(1, { status: "done", fixed: 6, refused })).toBe(0);
    expect(fixableLines(0, { status: "done", fixed: 6, refused })).toBe(0);
  });

  it("the bar says how many lines lose points and offers to fix them", () => {
    const onFix = vi.fn();
    render(<FixLinesBar linesToFix={4} run={idle} onFix={onFix} />);
    expect(screen.getByTestId("fix-lines-bar").textContent).toContain("4 lines still lose points");
    fireEvent.click(screen.getByRole("button", { name: "Fix all 4 lines" }));
    expect(onFix).toHaveBeenCalledTimes(1);
  });

  it("the bar's button is tall enough for a thumb", () => {
    render(<FixLinesBar linesToFix={4} run={idle} onFix={() => {}} />);
    expect((screen.getByTestId("fix-all-lines") as HTMLButtonElement).style.minHeight).toBe("44px");
  });

  it("the bar holds while working and goes when no line is left for it", () => {
    const { rerender, container } = render(<FixLinesBar linesToFix={4} run={{ status: "working" }} onFix={() => {}} />);
    expect((screen.getByTestId("fix-all-lines") as HTMLButtonElement).disabled).toBe(true);
    rerender(<FixLinesBar linesToFix={0} run={{ status: "done", fixed: 4, refused: [] }} onFix={() => {}} />);
    expect(container.firstChild).toBeNull();
    rerender(<FixLinesBar linesToFix={1} run={{ status: "done", fixed: 3, refused }} onFix={() => {}} />);
    expect(container.firstChild).toBeNull();
    rerender(<FixLinesBar linesToFix={null} run={idle} onFix={() => {}} />);
    expect(container.firstChild).toBeNull();
  });

  it("whether there is anything to show under the button", () => {
    expect(hasFixResults(idle, [])).toBe(false);
    expect(hasFixResults({ status: "working" }, [])).toBe(false);
    expect(hasFixResults({ status: "done", fixed: 0, refused: [] }, [])).toBe(true);
    expect(hasFixResults({ status: "error", message: "x" }, [])).toBe(true);
    expect(hasFixResults(idle, [blank(1, "Served [N] patients.")])).toBe(true);
  });

  it("the results show what was written, what was not, and the numbers, with no button", () => {
    const onFill = vi.fn();
    render(
      <FixResults
        run={{ status: "done", fixed: 3, refused }}
        blanks={[blank(2, "Served [N] patients per shift.")]}
        onFill={onFill}
        onShow={() => {}}
        {...noChecks}
      />,
    );
    expect(screen.getByTestId("fix-outcome").textContent).toBe("Rewrote 3 lines.");
    expect(screen.getByTestId("refused-row").textContent).toContain("A line that was refused");
    expect(screen.getAllByTestId("blank-row")).toHaveLength(1);
    expect(screen.queryByTestId("fix-all-lines")).toBeNull();
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "14" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onFill).toHaveBeenCalledWith(2, "14");
  });

  it("the results are nothing at all before a run and with no blanks", () => {
    const { container } = render(<FixResults run={idle} blanks={[]} onFill={() => {}} onShow={() => {}} {...noChecks} />);
    expect(container.firstChild).toBeNull();
  });

  it("the results show a failure", () => {
    render(<FixResults run={{ status: "error", message: "We couldn't write the fixes just now. Try again." }} blanks={[]} onFill={() => {}} onShow={() => {}} {...noChecks} />);
    expect(screen.getByRole("alert").textContent).toBe("We couldn't write the fixes just now. Try again.");
  });

  it("a box on a touch screen is large enough that focusing it does not zoom the page", () => {
    const { rerender } = render(<FixResults run={idle} blanks={[blank(2, "Served [N] patients.")]} onFill={() => {}} onShow={() => {}} {...noChecks} touch />);
    expect(TOUCH_FIELD_FONT_PX).toBeGreaterThanOrEqual(16);
    expect((screen.getByRole("textbox") as HTMLInputElement).style.fontSize).toBe(`${TOUCH_FIELD_FONT_PX}px`);
    rerender(<FixResults run={idle} blanks={[blank(2, "Served [N] patients.")]} onFill={() => {}} onShow={() => {}} {...noChecks} />);
    expect((screen.getByRole("textbox") as HTMLInputElement).style.fontSize).toBe("12px");
  });
});

describe("numbers the model wrote", () => {
  const two = [
    check(2, "Cut prep time by 35% for 12 managers.", ["35%", "12"]),
    check(5, "Scheduled freight for 6 warehouses.", ["6"]),
  ];

  it("says before the click that an estimate is written where a line has no number", () => {
    show({ linesToFix: 9 });
    expect(screen.getByTestId("fix-intro").textContent).toBe(
      "One click rewrites them. Where a line has no number, we write in an estimate and list it for you to check.",
    );
  });

  it("lists every written-in figure in a box holding the estimate, and counts them", () => {
    show({ linesToFix: 0, run: { status: "done", fixed: 2, refused: [] }, checks: two });
    const section = screen.getByTestId("fix-checks");
    expect(within(section).getByText("3 numbers to check")).toBeTruthy();
    expect(section.textContent).toContain("Your résumé did not give these figures, so we estimated them.");
    const rows = within(section).getAllByTestId("check-row");
    expect(rows).toHaveLength(2);
    const boxes = within(section).getAllByTestId("figure-box") as HTMLInputElement[];
    expect(boxes.map((b) => b.value)).toEqual(["35%", "12", "6"]);
    // The line reads as it does in the résumé, with the boxes where the figures are.
    expect(rows[0].textContent).toContain("Cut prep time by ");
    expect(rows[0].textContent).toContain(" managers.");
  });

  it("uses the singular for one figure", () => {
    show({ linesToFix: 0, checks: [two[1]] });
    expect(screen.getByText("1 number to check")).toBeTruthy();
    expect(screen.getByTestId("check-row-confirm").textContent).toBe("This is right");
  });

  it("a number typed over the estimate replaces that figure in that line", () => {
    const { onCorrect, onConfirm } = show({ linesToFix: 0, checks: two });
    const boxes = screen.getAllByTestId("figure-box");
    fireEvent.change(boxes[0], { target: { value: "28%" } });
    fireEvent.keyDown(boxes[0], { key: "Enter" });
    expect(onCorrect).toHaveBeenCalledTimes(1);
    expect(onCorrect).toHaveBeenCalledWith(2, "35%", "28%");
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("leaving the box keeps a changed number", () => {
    const { onCorrect } = show({ linesToFix: 0, checks: two });
    const boxes = screen.getAllByTestId("figure-box");
    fireEvent.change(boxes[2], { target: { value: "9" } });
    fireEvent.blur(boxes[2]);
    expect(onCorrect).toHaveBeenCalledWith(5, "6", "9");
  });

  it("Enter on an unchanged estimate says that one figure is right", () => {
    const { onCorrect, onConfirm } = show({ linesToFix: 0, checks: two });
    fireEvent.keyDown(screen.getAllByTestId("figure-box")[1], { key: "Enter" });
    expect(onConfirm).toHaveBeenCalledWith([2], "12");
    expect(onCorrect).not.toHaveBeenCalled();
  });

  it("leaving an unchanged box says nothing about it", () => {
    const { onCorrect, onConfirm } = show({ linesToFix: 0, checks: two });
    fireEvent.blur(screen.getAllByTestId("figure-box")[0]);
    expect(onCorrect).not.toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("words typed over a number are not taken, and the estimate is shown again", () => {
    const { onCorrect, onConfirm } = show({ linesToFix: 0, checks: two });
    const box = screen.getAllByTestId("figure-box")[0] as HTMLInputElement;
    fireEvent.change(box, { target: { value: "lots" } });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(onCorrect).not.toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
    expect(box.value).toBe("35%");
  });

  it("a line's own button says every figure in that line is right", () => {
    const { onConfirm } = show({ linesToFix: 0, checks: two });
    const buttons = screen.getAllByTestId("check-row-confirm");
    expect(buttons[0].textContent).toBe("These are right");
    fireEvent.click(buttons[0]);
    expect(onConfirm).toHaveBeenCalledWith([2]);
  });

  it("one button says the lines on screen are right, and only those", () => {
    const many = Array.from({ length: CHECKS_SHOWN + 2 }, (_, i) => check(i, `Served ${i + 10} sites.`, [`${i + 10}`]));
    const { onConfirm } = show({ linesToFix: 0, checks: many });
    expect(screen.getAllByTestId("check-row")).toHaveLength(CHECKS_SHOWN);
    expect(screen.getByText("And 2 more lines after these.")).toBeTruthy();
    // The heading counts every figure, shown or not.
    expect(screen.getByText(`${CHECKS_SHOWN + 2} numbers to check`)).toBeTruthy();
    fireEvent.click(screen.getByTestId("check-confirm-shown"));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onConfirm).toHaveBeenCalledWith([0, 1, 2, 3, 4]);
  });

  it("with one line listed there is no second button saying the same thing", () => {
    show({ linesToFix: 0, checks: [two[0]] });
    expect(screen.queryByTestId("check-confirm-shown")).toBeNull();
  });

  it("shows the line in the résumé", () => {
    const { onShow } = show({ linesToFix: 0, checks: [two[1]] });
    fireEvent.click(screen.getByRole("button", { name: "Show in résumé" }));
    expect(onShow).toHaveBeenCalledWith(5);
  });

  it("the card stays while there is a number to check, with nothing left to fix and no run to report", () => {
    const { container } = show({ linesToFix: 0, checks: [two[1]] });
    expect(container.firstChild).not.toBeNull();
    expect(screen.queryByTestId("fix-all-lines")).toBeNull();
    expect(hasFixResults(idle, [], [two[1]])).toBe(true);
    expect(hasFixResults(idle, [], [])).toBe(false);
  });

  it("there is no list when nothing was written in", () => {
    show({ linesToFix: 0, run: { status: "done", fixed: 2, refused: [] }, checks: [] });
    expect(screen.queryByTestId("fix-checks")).toBeNull();
  });

  it("a box is as wide as its figure and no wider than a short number", () => {
    expect(figureBoxWidthCh("6")).toBe(5);
    expect(figureBoxWidthCh("35%")).toBe(5);
    expect(figureBoxWidthCh("$1,250,000")).toBe(12);
    expect(figureBoxWidthCh("x".repeat(40))).toBe(14);
    show({ linesToFix: 0, checks: [two[1]] });
    const box = screen.getByTestId("figure-box") as HTMLInputElement;
    // Inline, at its own width: the app's base rule would make it a full-width block.
    expect(box.style.display).toBe("inline-block");
    expect(box.style.width).toBe("5ch");
  });

  it("on a touch screen the box does not zoom the page and the buttons are large enough to press", () => {
    render(<FixResults run={idle} blanks={[]} onFill={() => {}} onShow={() => {}} checks={two} onCorrect={() => {}} onConfirm={() => {}} touch />);
    expect((screen.getAllByTestId("figure-box")[0] as HTMLInputElement).style.fontSize).toBe(`${TOUCH_FIELD_FONT_PX}px`);
    expect((screen.getByTestId("check-confirm-shown") as HTMLButtonElement).style.minHeight).toBe("44px");
  });

  it("blanks and written-in numbers are listed apart", () => {
    show({ linesToFix: 0, checks: [two[1]], blanks: [blank(7, "Served [N] patients.")] });
    expect(screen.getByText("1 number to check")).toBeTruthy();
    expect(screen.getByText("1 number to fill in")).toBeTruthy();
    expect(screen.getAllByTestId("check-row")).toHaveLength(1);
    expect(screen.getAllByTestId("blank-row")).toHaveLength(1);
  });
});
