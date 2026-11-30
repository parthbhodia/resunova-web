"use client";

import { useEffect, useMemo, useState } from "react";
import { fetchCountedScore, type CountedScore } from "@/lib/countedScore";

/**
 * The exact score of the résumé with the person's edits in it, as they edit.
 *
 * `before` is the score of the text as scanned and `after` the score of the
 * text with the applied fixes. Both are counted by the API from the text, so
 * `after` is the number a save stores. There is no estimate in here.
 *
 *  - `idle`: nothing has been edited, so there is nothing to compare.
 *  - `loading`: the first answer for these edits has not arrived yet.
 *  - `ready`: both numbers are known. `pending` is true while a newer edit is
 *    being counted; the last answer stays on screen so the number does not
 *    blink out on every keystroke.
 *  - `unavailable`: the recount could not be reached (an older API, a dropped
 *    connection). The caller falls back to its estimate and says so.
 */
export type LiveCountedScore =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; before: number; after: number; counted: CountedScore; pending: boolean }
  | { status: "unavailable" };

export const RECOUNT_DEBOUNCE_MS = 350;
const CACHE_MAX = 24;

// Text in, score out, and the answer never changes for a given text, so it is
// safe to keep. Toggling a fix off and on again costs no request.
const cache = new Map<string, CountedScore>();

function remember(text: string, counted: CountedScore) {
  cache.delete(text);
  cache.set(text, counted);
  while (cache.size > CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

/** Test seam: forget every remembered score. */
export function clearCountedScoreCache() {
  cache.clear();
}

async function countedFor(text: string, signal: AbortSignal): Promise<CountedScore> {
  const hit = cache.get(text);
  if (hit) return hit;
  const counted = await fetchCountedScore(text, signal);
  remember(text, counted);
  return counted;
}

/**
 * The counted score of one text, or null when it cannot be had. For the save
 * path: the score stored with an edit is counted from exactly the text being
 * stored, and a save must never fail because the recount did.
 */
export async function countedScoreOrNull(text: string): Promise<CountedScore | null> {
  if (!text.trim()) return null;
  try {
    return await countedFor(text, new AbortController().signal);
  } catch {
    return null;
  }
}

type Answer =
  | { base: string; text: string; before: number; counted: CountedScore }
  | { base: string; text: string; failed: true };

export function useCountedScoreForEdits(opts: {
  /** The text as scanned. */
  baseText: string | null | undefined;
  /** The text with the applied edits baked in, or null when nothing is applied. */
  editedText: string | null | undefined;
  /** The scan's own score when it was counted by the same rules; saves a request. */
  knownBaseScore?: number | null;
}): LiveCountedScore {
  const { knownBaseScore } = opts;
  const base = (opts.baseText ?? "").trim() ? (opts.baseText as string) : null;
  const edited = (opts.editedText ?? "").trim() ? (opts.editedText as string) : null;
  const active = !!base && !!edited && edited !== base;
  // Only what arrives later is state. Everything that can be worked out from
  // the two texts is worked out while rendering.
  const [answer, setAnswer] = useState<Answer | null>(null);

  useEffect(() => {
    if (!active || !base || !edited) return;
    const controller = new AbortController();
    let alive = true;
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const [counted, before] = await Promise.all([
            countedFor(edited, controller.signal),
            typeof knownBaseScore === "number"
              ? Promise.resolve(knownBaseScore)
              : countedFor(base, controller.signal).then((c) => c.overallScore),
          ]);
          if (alive) setAnswer({ base, text: edited, before, counted });
        } catch {
          if (alive && !controller.signal.aborted) setAnswer({ base, text: edited, failed: true });
        }
      })();
    }, cache.has(edited) ? 0 : RECOUNT_DEBOUNCE_MS);
    return () => {
      alive = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [active, base, edited, knownBaseScore]);

  return useMemo<LiveCountedScore>(() => {
    if (!active) return { status: "idle" };
    // An answer for another résumé says nothing about this one.
    if (!answer || answer.base !== base) return { status: "loading" };
    const current = answer.text === edited;
    if ("failed" in answer) return current ? { status: "unavailable" } : { status: "loading" };
    return {
      status: "ready",
      before: answer.before,
      after: answer.counted.overallScore,
      counted: answer.counted,
      // The last answer stays up while a newer edit is counted.
      pending: !current,
    };
  }, [active, answer, base, edited]);
}
