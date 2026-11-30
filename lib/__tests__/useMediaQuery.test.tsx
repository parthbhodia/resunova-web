/**
 * The screen-width hook: it reports what the query says now, follows a change,
 * and is false where there is no `matchMedia` to ask.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useMediaQuery } from "@/hooks/useMediaQuery";

const original = window.matchMedia;
afterEach(() => {
  Object.defineProperty(window, "matchMedia", { value: original, configurable: true, writable: true });
});

function fakeMatchMedia(initial: boolean) {
  let matches = initial;
  const listeners = new Set<() => void>();
  const asked: string[] = [];
  const mql = {
    get matches() { return matches; },
    addEventListener: (_: string, fn: () => void) => { listeners.add(fn); },
    removeEventListener: (_: string, fn: () => void) => { listeners.delete(fn); },
  };
  Object.defineProperty(window, "matchMedia", {
    value: (query: string) => { asked.push(query); return mql; },
    configurable: true,
    writable: true,
  });
  return {
    asked,
    listeners,
    set(next: boolean) { matches = next; listeners.forEach((fn) => fn()); },
  };
}

describe("useMediaQuery", () => {
  it("says what the query says now, for the query it was given", () => {
    const narrow = fakeMatchMedia(true);
    expect(renderHook(() => useMediaQuery("(max-width: 1024px)")).result.current).toBe(true);
    expect(narrow.asked).toContain("(max-width: 1024px)");
    fakeMatchMedia(false);
    expect(renderHook(() => useMediaQuery("(max-width: 1024px)")).result.current).toBe(false);
  });

  it("follows the screen when it changes, and stops listening when it is gone", () => {
    const media = fakeMatchMedia(false);
    const { result, unmount } = renderHook(() => useMediaQuery("(max-width: 1024px)"));
    expect(result.current).toBe(false);
    act(() => media.set(true));
    expect(result.current).toBe(true);
    act(() => media.set(false));
    expect(result.current).toBe(false);
    unmount();
    expect(media.listeners.size).toBe(0);
  });

  it("is false where there is no matchMedia", () => {
    Object.defineProperty(window, "matchMedia", { value: undefined, configurable: true, writable: true });
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(renderHook(() => useMediaQuery("(max-width: 1024px)")).result.current).toBe(false);
    spy.mockRestore();
  });
});
