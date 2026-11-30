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
  FixLinesBar,
  FixResults,
  REFUSED_SHOWN,
  TOUCH_FIELD_FONT_PX,
  blankBoxWidthCh,
  fixableLines,
  hasFixResults,
  type FixRunState,
} from "@/components/analyze/FixEverythingCard";
import type { BlankLine } from "@/lib/lineFixes";

const idle: FixRunState = { status: "idle" };

function show(over: Partial<React.ComponentProps<typeof FixEverythingCard>> = {}) {
  const onFix = vi.fn();
  const onFill = vi.fn();
  const onShow = vi.fn();
  const view = render(
    <FixEverythingCard linesToFix={9} run={idle} onFix={onFix} blanks={[]} onFill={onFill} onShow={onShow} {...over} />,
  );
  return { onFix, onFill, onShow, ...view };
}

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
    const { container } = render(<FixResults run={idle} blanks={[]} onFill={() => {}} onShow={() => {}} />);
    expect(container.firstChild).toBeNull();
  });

  it("the results show a failure", () => {
    render(<FixResults run={{ status: "error", message: "We couldn't write the fixes just now. Try again." }} blanks={[]} onFill={() => {}} onShow={() => {}} />);
    expect(screen.getByRole("alert").textContent).toBe("We couldn't write the fixes just now. Try again.");
  });

  it("a box on a touch screen is large enough that focusing it does not zoom the page", () => {
    const { rerender } = render(<FixResults run={idle} blanks={[blank(2, "Served [N] patients.")]} onFill={() => {}} onShow={() => {}} touch />);
    expect(TOUCH_FIELD_FONT_PX).toBeGreaterThanOrEqual(16);
    expect((screen.getByRole("textbox") as HTMLInputElement).style.fontSize).toBe(`${TOUCH_FIELD_FONT_PX}px`);
    rerender(<FixResults run={idle} blanks={[blank(2, "Served [N] patients.")]} onFill={() => {}} onShow={() => {}} />);
    expect((screen.getByRole("textbox") as HTMLInputElement).style.fontSize).toBe("12px");
  });
});
