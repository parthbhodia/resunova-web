import { describe, expect, it } from "vitest";
import { addedSummarySentence, withoutSummarySentence } from "@/lib/summarySentence";
import { deriveResumeChanges } from "@/lib/tailorChangeLog";
import type { QueueItem } from "@/lib/tailorWorkQueue";

const SUMMARY = "Fullstack developer with 6 years building data-heavy web applications";
const SENTENCE = "Looking to bring this experience to clinical and administrative workflows.";

describe("a sentence added to the summary", () => {
  it("is the part the original did not have", () => {
    expect(addedSummarySentence(SUMMARY, `${SUMMARY}. ${SENTENCE}`)).toBe(SENTENCE);
    expect(addedSummarySentence(`${SUMMARY}.`, `${SUMMARY}. ${SENTENCE}`)).toBe(SENTENCE);
  });

  it("keeps the person's own wording when they edit the sentence first", () => {
    const mine = "Keen to apply this to healthcare.";
    expect(addedSummarySentence(SUMMARY, `${SUMMARY}. ${mine}`, SENTENCE)).toBe(mine);
  });

  it("falls back to the server's sentence when the summary itself was reworded", () => {
    expect(addedSummarySentence(SUMMARY, `Engineer. ${SENTENCE}`, SENTENCE)).toBe(SENTENCE);
  });

  it("is taken back out without touching the rest", () => {
    expect(withoutSummarySentence(`${SUMMARY}. ${SENTENCE}`, SENTENCE)).toBe(`${SUMMARY}.`);
    expect(withoutSummarySentence(`${SUMMARY}. ${SENTENCE} Based in Baltimore.`, SENTENCE))
      .toBe(`${SUMMARY}. Based in Baltimore.`);
  });

  it("leaves a summary alone when the sentence is no longer there", () => {
    expect(withoutSummarySentence(`${SUMMARY}.`, SENTENCE)).toBe(`${SUMMARY}.`);
    expect(withoutSummarySentence(`${SUMMARY}.`, "")).toBe(`${SUMMARY}.`);
  });
});

describe("the change log", () => {
  const row = (name: string): QueueItem => ({
    id: `contextual:${name}`, name, kind: "contextual", status: "applied", detail: "",
  });

  it("lists a summary sentence as its own kind of change, with no bullet", () => {
    const changes = deriveResumeChanges(
      [row("clinical and administrative workflows")],
      [{ label: "clinical and administrative workflows", appliedText: SENTENCE, via: "summary", originalText: SUMMARY }],
      {},
      [{ originalBullet: "Built a dashboard for clinical and administrative workflows." }],
    );
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({
      kind: "summary", applied: SENTENCE, bulletIndex: -1,
      requirements: ["clinical and administrative workflows"],
    });
  });

  it("gives two rows answered by one sentence one receipt", () => {
    const changes = deriveResumeChanges(
      [row("healthcare"), row("healthcare workflows")],
      [
        { label: "healthcare", appliedText: SENTENCE, via: "summary" },
        { label: "healthcare workflows", appliedText: SENTENCE, via: "summary" },
      ],
      {},
      [],
    );
    expect(changes).toHaveLength(1);
    expect(changes[0].requirements).toEqual(["healthcare", "healthcare workflows"]);
  });
});

import { appendSummarySentence, splitSummarySuggestion } from "@/lib/summarySentence";

describe("the bulk pass's summary sentence", () => {
  it("adds a sentence to the end, closing the summary first", () => {
    expect(appendSummarySentence(SUMMARY, SENTENCE)).toBe(`${SUMMARY}. ${SENTENCE}`);
    expect(appendSummarySentence(`${SUMMARY}.`, SENTENCE)).toBe(`${SUMMARY}. ${SENTENCE}`);
  });

  it("adds two rows' sentences one after the other, and one sentence once", () => {
    const second = "Looking to bring this experience to healthcare workflows.";
    const once = appendSummarySentence(SUMMARY, SENTENCE);
    expect(appendSummarySentence(once, second)).toBe(`${SUMMARY}. ${SENTENCE} ${second}`);
    expect(appendSummarySentence(once, SENTENCE)).toBe(once);
  });

  it("separates the summary suggestion from the bullet rewrites", () => {
    const rows: Array<{ id: string; target?: string }> = [
      { id: "summary1", target: "summary" },
      { id: "gf1" },
      { id: "gf2", target: "" },
    ];
    const split = splitSummarySuggestion(rows);
    expect(split.summary?.id).toBe("summary1");
    expect(split.bullets.map((s) => s.id)).toEqual(["gf1", "gf2"]);
    expect(splitSummarySuggestion([rows[1]]).summary).toBeNull();
  });
});
