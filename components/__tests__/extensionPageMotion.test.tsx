import type { ReactNode } from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render } from "@testing-library/react";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));

import ExtensionPage from "@/components/ExtensionPage";

// The page's entrances, the self-filling hero form and the parallax all hang
// off one class the root gets after hydration. These tests hold the two rules
// that make that safe: nothing is hidden for a visitor who asked for reduced
// motion, and nothing is hidden before the script has run.

const observed: Element[] = [];

function stubBrowser(reduce: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((q: string) => ({
      matches: q.includes("reduce") ? reduce : q.includes("pointer: fine"),
      media: q,
      addEventListener: () => {},
      removeEventListener: () => {},
    })),
  );
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe(el: Element) { observed.push(el); }
      unobserve() {}
      disconnect() {}
    },
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  observed.length = 0;
});

describe("extension page motion", () => {
  it("turns motion on after hydration and watches every entrance", () => {
    stubBrowser(false);
    const { container } = render(<ExtensionPage />);
    const root = container.querySelector(".ext-root");
    expect(root?.classList.contains("ext-motion")).toBe(true);
    const reveals = container.querySelectorAll("[data-reveal]");
    expect(reveals.length).toBeGreaterThan(5);
    expect(observed.length).toBe(reveals.length);
  });

  it("never turns motion on for a visitor who asked for reduced motion", () => {
    stubBrowser(true);
    const { container } = render(<ExtensionPage />);
    expect(container.querySelector(".ext-root")?.classList.contains("ext-motion")).toBe(false);
    expect(observed.length).toBe(0);
  });

  it("hides nothing in the markup itself, so crawlers and no-JS visitors see every word", () => {
    // No matchMedia at all, as on a server render or an old browser.
    vi.stubGlobal("matchMedia", undefined);
    const { container } = render(<ExtensionPage />);
    expect(container.querySelector(".ext-root")?.classList.contains("ext-motion")).toBe(false);
    // Keyframes only run when a rule applies them, and every rule that applies
    // one is checked below, so they are left out of the scan.
    const css = (container.querySelector("style")?.textContent ?? "").replace(
      /@keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g,
      "",
    );
    // Every rule that hides or offsets content is scoped under .ext-motion.
    for (const rule of css.split("}")) {
      if (/opacity:\s*0[;\s]|clip-path:\s*inset\(0 100%/.test(rule)) {
        expect(rule, rule.trim().slice(0, 80)).toContain(".ext-motion");
      }
    }
  });

  it("labels the hero illustration as one image and says it is made up", () => {
    const { container, getByText } = render(<ExtensionPage />);
    const stage = container.querySelector(".ext-stage");
    expect(stage?.getAttribute("role")).toBe("img");
    expect(stage?.getAttribute("aria-label")).toMatch(/made-up company/);
    expect(getByText("Illustration: a made-up company and profile.")).toBeInTheDocument();
  });
});
