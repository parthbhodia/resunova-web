import type { ReactNode } from "react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect, vi, afterEach } from "vitest";
import { act, render } from "@testing-library/react";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));

import ExtensionBand from "@/components/landing/ExtensionBand";
import { CHROME_STORE_URL } from "@/lib/extensionContent";

// The homepage band reuses the /extension hero's illustrated form. These tests
// hold the same two rules as that page (nothing hidden for reduced motion or
// before the script runs) plus the one this band adds: the fill waits until
// the band is on screen, so a reader scrolling down sees it happen.

let fire: ((hit: boolean) => void) | null = null;

function stubBrowser(reduce: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((q: string) => ({
      matches: q.includes("reduce") ? reduce : false,
      media: q,
      addEventListener: () => {},
      removeEventListener: () => {},
    })),
  );
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(cb: (e: Array<{ isIntersecting: boolean }>) => void) {
        fire = (hit) => cb([{ isIntersecting: hit }]);
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
}

const C = { bg: "#f6f8fa" };

afterEach(() => {
  vi.unstubAllGlobals();
  fire = null;
});

describe("homepage extension band", () => {
  it("holds the fill still until the band is on screen, then plays it", () => {
    stubBrowser(false);
    const { container } = render(<ExtensionBand C={C} />);
    const band = container.querySelector("#extension")!;
    expect(band.classList.contains("ext-motion")).toBe(true);
    expect(band.classList.contains("ext-wait")).toBe(true);

    act(() => fire!(false));
    expect(band.classList.contains("ext-wait")).toBe(true);

    act(() => fire!(true));
    expect(band.classList.contains("ext-wait")).toBe(false);
    expect(band.classList.contains("ext-motion")).toBe(true);
  });

  it("never sets up motion for a visitor who asked for reduced motion", () => {
    stubBrowser(true);
    const { container } = render(<ExtensionBand C={C} />);
    const band = container.querySelector("#extension")!;
    expect(band.classList.contains("ext-motion")).toBe(false);
    expect(band.classList.contains("ext-wait")).toBe(false);
  });

  it("hides nothing in the markup itself, so crawlers and no-JS visitors see the whole form", () => {
    vi.stubGlobal("matchMedia", undefined);
    const { container } = render(<ExtensionBand C={C} />);
    expect(container.querySelector("#extension")?.classList.contains("ext-motion")).toBe(false);
    const css = (container.querySelector("style")?.textContent ?? "").replace(
      /@keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g,
      "",
    );
    for (const rule of css.split("}")) {
      if (/opacity:\s*0[;\s]|clip-path:\s*inset\(0 100%/.test(rule)) {
        expect(rule, rule.trim().slice(0, 80)).toContain(".ext-motion");
      }
      if (/animation-play-state:\s*paused/.test(rule)) {
        expect(rule, rule.trim().slice(0, 80)).toContain(".ext-wait");
      }
    }
  });

  it("sends Add to Chrome to the store in a new tab and offers the full page", () => {
    const { getByRole } = render(<ExtensionBand C={C} />);
    const store = getByRole("link", { name: /Add to Chrome/ });
    expect(store.getAttribute("href")).toBe(CHROME_STORE_URL);
    expect(store.getAttribute("target")).toBe("_blank");
    expect(store.getAttribute("rel")).toBe("noopener noreferrer");
    expect(getByRole("link", { name: /See how it works/ }).getAttribute("href")).toBe("/extension/");
  });

  it("says the form is an illustration, and names only sites the extension handles", () => {
    const { container, getByText } = render(<ExtensionBand C={C} />);
    expect(container.querySelector(".ext-stage")?.getAttribute("role")).toBe("img");
    expect(getByText("Illustration: a made-up company and profile.")).toBeInTheDocument();
    const note = container.querySelector(".lp-ext-note")?.textContent ?? "";
    expect(note).toMatch(/Greenhouse, Lever, Ashby, Workday and LinkedIn Easy Apply/);
    expect(note).not.toMatch(/Indeed and SmartRecruiters/);
    // Every claim in the band is one the extension keeps.
    expect(container.textContent).toMatch(/Never presses Submit/);
  });
});

describe("homepage wiring", () => {
  const read = (f: string) => readFileSync(join(process.cwd(), f), "utf8");
  const page = read("components/LandingPage.tsx");
  const header = read("components/landing/LandingHeader.tsx");

  it("renders the band and lists it in the floating section menu", () => {
    expect(page).toMatch(/<ExtensionBand C=\{C\} \/>/);
    expect(page).toMatch(/\{ id: "extension", label: "Extension"/);
  });

  it("announces the extension in the banner, under a key visitors have not dismissed", async () => {
    const { BANNER_KEY } = await import("@/components/LandingPage");
    // Anyone who closed the v2 banner ("AI bullet rewrites") must still see this one.
    expect(BANNER_KEY).not.toBe("rn-banner-v2");
    expect(page).not.toMatch(/localStorage\.(get|set)Item\("rn-banner/);
    expect(page).toMatch(/Stop retyping your résumé\. Resunova for Chrome autofills job applications in one click\./);
    // The extension never presses Submit, so the banner may not say it applies for you.
    const banner = page.slice(page.indexOf("Announcement banner"), page.indexOf("Dismiss banner"));
    expect(banner).not.toMatch(/auto[- ]?appl|applies for you|submits? for you/i);
    expect(page).toMatch(/href="\/extension\/"/);
    expect(page).not.toMatch(/8-dimension résumé scoring/);
  });

  it("lists the extension in the Features menu on desktop and on mobile", () => {
    const hits = header.match(/title: "Chrome Extension"[^}]*href: "\/extension\/"/g) ?? [];
    expect(hits.length).toBe(2);
  });
});
