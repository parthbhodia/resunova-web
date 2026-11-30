/**
 * The exact score, as fixes are applied.
 *
 * (The hook lives in hooks/; this test sits here because the test runner only
 * looks under components/ and lib/.)
 *
 * What a person sees on the chip is `before -> after`, both counted by the
 * API from the text. These hold: nothing is asked when nothing is edited, a
 * burst of edits costs one request, the last answer stays up while the next
 * is counted, an answer for another résumé is never shown, and a recount that
 * cannot be reached says so (the caller then falls back to its estimate).
 */
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  RECOUNT_DEBOUNCE_MS,
  clearCountedScoreCache,
  countedScoreOrNull,
  useCountedScoreForEdits,
} from "@/hooks/useCountedScoreForEdits";
import type { CountedScore } from "@/lib/countedScore";

const { fetchMock } = vi.hoisted(() => ({ fetchMock: vi.fn() }));

vi.mock("@/lib/countedScore", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/countedScore")>()),
  fetchCountedScore: fetchMock,
}));

const counted = (overallScore: number): CountedScore => ({
  scoreMethod: "checks_v1",
  overallScore,
  categoryScores: { quantification: overallScore },
  categoryRationales: {},
  scoreChecks: [],
    toFix: null,
});

/** Scores by text, so a test can say what each text is worth. */
function scores(table: Record<string, number>) {
  fetchMock.mockImplementation((text: string) =>
    text in table ? Promise.resolve(counted(table[text])) : Promise.reject(new Error("no such text")),
  );
}

async function settle(ms = RECOUNT_DEBOUNCE_MS) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

type Props = { baseText: string | null; editedText: string | null; knownBaseScore?: number | null };
const mount = (props: Props) => renderHook((p: Props) => useCountedScoreForEdits(p), { initialProps: props });

beforeEach(() => {
  vi.useFakeTimers();
  fetchMock.mockReset();
  clearCountedScoreCache();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("when there is nothing to compare", () => {
  it.each([
    ["no edits", { baseText: "BASE", editedText: null }],
    ["an empty edit", { baseText: "BASE", editedText: "   " }],
    ["an edit equal to the original", { baseText: "BASE", editedText: "BASE" }],
    ["no original text", { baseText: null, editedText: "EDITED" }],
  ])("%s: idle, and nothing is asked", async (_name, props) => {
    scores({ BASE: 70, EDITED: 80 });
    const { result } = mount(props);
    await settle(1000);
    expect(result.current).toEqual({ status: "idle" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("a result whose score was counted", () => {
  it("asks only for the edited text and keeps the scan's own score as the first number", async () => {
    scores({ EDITED: 78 });
    const { result } = mount({ baseText: "BASE", editedText: "EDITED", knownBaseScore: 71 });
    expect(result.current).toEqual({ status: "loading" });
    await settle();
    expect(result.current).toMatchObject({ status: "ready", before: 71, after: 78, pending: false });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("EDITED");
  });

  it("hands back the whole counted score, for the save", async () => {
    scores({ EDITED: 78 });
    const { result } = mount({ baseText: "BASE", editedText: "EDITED", knownBaseScore: 71 });
    await settle();
    expect(result.current.status === "ready" && result.current.counted).toEqual(counted(78));
  });

  it("a fix that lowers the score is shown as it is", async () => {
    scores({ EDITED: 66 });
    const { result } = mount({ baseText: "BASE", editedText: "EDITED", knownBaseScore: 71 });
    await settle();
    expect(result.current).toMatchObject({ status: "ready", before: 71, after: 66 });
  });
});

describe("a scan from before scores were counted", () => {
  it("counts both texts, so the two numbers are the same kind of number", async () => {
    scores({ BASE: 74, EDITED: 81 });
    const { result } = mount({ baseText: "BASE", editedText: "EDITED", knownBaseScore: null });
    await settle();
    expect(result.current).toMatchObject({ status: "ready", before: 74, after: 81 });
    expect(fetchMock.mock.calls.map((c) => c[0]).sort()).toEqual(["BASE", "EDITED"]);
  });

  it("counts the original once, however many edits follow", async () => {
    scores({ BASE: 74, E1: 76, E2: 79 });
    const { result, rerender } = mount({ baseText: "BASE", editedText: "E1" });
    await settle();
    rerender({ baseText: "BASE", editedText: "E2" });
    await settle();
    expect(result.current).toMatchObject({ before: 74, after: 79 });
    expect(fetchMock.mock.calls.filter((c) => c[0] === "BASE")).toHaveLength(1);
  });
});

describe("while editing", () => {
  it("a burst of edits costs one request, for the last text", async () => {
    scores({ E1: 72, E2: 74, E3: 77 });
    const { result, rerender } = mount({ baseText: "BASE", editedText: "E1", knownBaseScore: 71 });
    await settle(100);
    rerender({ baseText: "BASE", editedText: "E2", knownBaseScore: 71 });
    await settle(100);
    rerender({ baseText: "BASE", editedText: "E3", knownBaseScore: 71 });
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("E3");
    expect(result.current).toMatchObject({ status: "ready", after: 77 });
  });

  it("waits before asking", async () => {
    scores({ EDITED: 78 });
    mount({ baseText: "BASE", editedText: "EDITED", knownBaseScore: 71 });
    await settle(RECOUNT_DEBOUNCE_MS - 50);
    expect(fetchMock).not.toHaveBeenCalled();
    await settle(50);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("keeps the last answer up, marked as one edit behind, while the next is counted", async () => {
    scores({ E1: 75, E2: 80 });
    const { result, rerender } = mount({ baseText: "BASE", editedText: "E1", knownBaseScore: 71 });
    await settle();
    rerender({ baseText: "BASE", editedText: "E2", knownBaseScore: 71 });
    expect(result.current).toMatchObject({ status: "ready", after: 75, pending: true });
    await settle();
    expect(result.current).toMatchObject({ status: "ready", after: 80, pending: false });
  });

  it("an answer that arrives after the edit moved on is thrown away", async () => {
    let releaseFirst: (c: CountedScore) => void = () => {};
    fetchMock.mockImplementation((text: string) =>
      text === "E1" ? new Promise<CountedScore>((r) => { releaseFirst = r; }) : Promise.resolve(counted(80)),
    );
    const { result, rerender } = mount({ baseText: "BASE", editedText: "E1", knownBaseScore: 71 });
    await settle();
    rerender({ baseText: "BASE", editedText: "E2", knownBaseScore: 71 });
    await settle();
    expect(result.current).toMatchObject({ status: "ready", after: 80 });
    await act(async () => { releaseFirst(counted(10)); await Promise.resolve(); });
    expect(result.current).toMatchObject({ status: "ready", after: 80, pending: false });
  });

  it("undoing every edit goes back to idle", async () => {
    scores({ EDITED: 78 });
    const { result, rerender } = mount({ baseText: "BASE", editedText: "EDITED", knownBaseScore: 71 });
    await settle();
    rerender({ baseText: "BASE", editedText: null, knownBaseScore: 71 });
    expect(result.current).toEqual({ status: "idle" });
  });

  it("a text counted before is not asked for again", async () => {
    scores({ E1: 75, E2: 80 });
    const { result, rerender } = mount({ baseText: "BASE", editedText: "E1", knownBaseScore: 71 });
    await settle();
    rerender({ baseText: "BASE", editedText: "E2", knownBaseScore: 71 });
    await settle();
    rerender({ baseText: "BASE", editedText: "E1", knownBaseScore: 71 });
    await settle(0);
    expect(result.current).toMatchObject({ status: "ready", after: 75, pending: false });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("another résumé", () => {
  it("never shows the score of the résumé that was open before", async () => {
    scores({ "A-EDITED": 90, "B-EDITED": 55 });
    const { result, rerender } = mount({ baseText: "A", editedText: "A-EDITED", knownBaseScore: 85 });
    await settle();
    expect(result.current).toMatchObject({ status: "ready", after: 90 });
    rerender({ baseText: "B", editedText: "B-EDITED", knownBaseScore: 50 });
    // Not "ready, 85 -> 90, pending": those numbers belong to résumé A.
    expect(result.current).toEqual({ status: "loading" });
    await settle();
    expect(result.current).toMatchObject({ status: "ready", before: 50, after: 55 });
  });
});

describe("when the recount cannot be reached", () => {
  it("says so, and shows no number", async () => {
    fetchMock.mockRejectedValue(new Error("analyze-recount failed (404)"));
    const { result } = mount({ baseText: "BASE", editedText: "EDITED", knownBaseScore: 71 });
    await settle();
    expect(result.current).toEqual({ status: "unavailable" });
  });

  it("a failure counting the original is a failure too", async () => {
    scores({ EDITED: 78 });
    const { result } = mount({ baseText: "BASE", editedText: "EDITED", knownBaseScore: null });
    await settle();
    expect(result.current).toEqual({ status: "unavailable" });
  });

  it("tries again on the next edit, and recovers", async () => {
    fetchMock.mockRejectedValueOnce(new Error("down"));
    const { result, rerender } = mount({ baseText: "BASE", editedText: "E1", knownBaseScore: 71 });
    await settle();
    expect(result.current).toEqual({ status: "unavailable" });
    scores({ E2: 80 });
    rerender({ baseText: "BASE", editedText: "E2", knownBaseScore: 71 });
    expect(result.current).toEqual({ status: "loading" });
    await settle();
    expect(result.current).toMatchObject({ status: "ready", before: 71, after: 80 });
  });

  it("a failed text is not remembered as a score", async () => {
    fetchMock.mockRejectedValueOnce(new Error("down"));
    const { rerender } = mount({ baseText: "BASE", editedText: "E1", knownBaseScore: 71 });
    await settle();
    scores({ E1: 75, E2: 80 });
    rerender({ baseText: "BASE", editedText: "E2", knownBaseScore: 71 });
    await settle();
    rerender({ baseText: "BASE", editedText: "E1", knownBaseScore: 71 });
    await settle();
    expect(fetchMock.mock.calls.filter((c) => c[0] === "E1")).toHaveLength(2);
  });
});

describe("the score stored with a save", () => {
  beforeEach(() => vi.useRealTimers());

  it("is counted from exactly the text being saved", async () => {
    scores({ "the saved text": 82 });
    await expect(countedScoreOrNull("the saved text")).resolves.toEqual(counted(82));
    expect(fetchMock.mock.calls[0][0]).toBe("the saved text");
  });

  it("is null, never a throw, when the recount fails: a save must not fail with it", async () => {
    fetchMock.mockRejectedValue(new Error("down"));
    await expect(countedScoreOrNull("the saved text")).resolves.toBeNull();
  });

  it("is null for an empty text, and nothing is asked", async () => {
    await expect(countedScoreOrNull("   ")).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("uses the score the chip already fetched for that text", async () => {
    scores({ SAME: 77 });
    await countedScoreOrNull("SAME");
    await countedScoreOrNull("SAME");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
