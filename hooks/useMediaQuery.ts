"use client";

import { useSyncExternalStore } from "react";

/**
 * Whether a CSS media query matches right now, kept up to date.
 *
 * For the cases where a layout switch in CSS also changes WHAT is rendered:
 * hiding a second copy with `display: none` would leave two of the same
 * control in the page. False where there is no window (the server, a test
 * without `matchMedia`).
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {};
      const mql = window.matchMedia(query);
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    },
    () => (typeof window.matchMedia === "function" ? window.matchMedia(query).matches : false),
    () => false,
  );
}
