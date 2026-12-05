import type { ReactNode } from "react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";

// The sitemap lists today's job postings from the API. This file is about the
// /extension/ entry, so the job list is empty rather than a network call.
vi.mock("@/lib/publicJobs", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/publicJobs")>()),
  fetchSitemapJobs: async () => ({ jobs: [], generatedAt: null }),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));

import sitemap from "@/app/sitemap";
import { metadata } from "@/app/extension/page";
import ExtensionPage from "@/components/ExtensionPage";
import { CHROME_STORE_URL, FAQ_ITEMS, FEATURES, HOW_IT_WORKS, SUPPORTED_ATS } from "@/lib/extensionContent";

// The listing was published in December 2026. Until then every link to it was
// switched off by an unset NEXT_PUBLIC_CHROME_STORE_URL, which is exactly the
// state a forgotten env var would silently put back. The address is now part
// of the code, and these tests hold the links on.
const LISTING_ID = "lineenbkdfdekcoanhlflbnohpbpbjpd";

describe("the Chrome Web Store listing is linked", () => {
  it("points at the live listing, by its extension id", () => {
    const url = new URL(CHROME_STORE_URL);
    expect(url.protocol).toBe("https:");
    expect(url.hostname).toBe("chromewebstore.google.com");
    expect(url.pathname.endsWith(`/${LISTING_ID}`)).toBe(true);
  });

  it("puts /extension/ in the sitemap and leaves it indexable", async () => {
    const urls = (await sitemap()).map((e) => e.url);
    expect(urls.some((u) => u.endsWith("/extension/"))).toBe(true);
    const robots = metadata.robots as { index?: boolean } | undefined;
    expect(robots?.index).not.toBe(false);
  });

  it("no longer reads the old switch, so an unset env var cannot hide the links again", () => {
    const files = [
      "lib/extensionContent.ts",
      "app/sitemap.ts",
      "app/extension/page.tsx",
      "components/ExtensionPage.tsx",
      "components/ExtensionConnect.tsx",
      "components/ConnectedExtensionsCard.tsx",
      "components/LandingPage.tsx",
    ];
    for (const f of files) {
      const code = readFileSync(join(process.cwd(), f), "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/^\s*\/\/.*$/gm, "");
      expect(code, f).not.toMatch(/IS_STORE_LIVE|process\.env\.NEXT_PUBLIC_CHROME_STORE_URL/);
    }
  });

  it("the landing footer links the extension page", () => {
    // LandingPage is too large to mount here; the footer entry is a literal.
    const code = readFileSync(join(process.cwd(), "components/LandingPage.tsx"), "utf8");
    expect(code).toContain('["Chrome Extension", "/extension/"]');
  });
});

describe("the extension page", () => {
  it("every Add to Chrome button opens the listing in a new tab", () => {
    render(<ExtensionPage />);
    const buttons = screen.getAllByRole("link", { name: "Add to Chrome" });
    expect(buttons.length).toBe(2);
    for (const b of buttons) {
      expect(b).toHaveAttribute("href", CHROME_STORE_URL);
      expect(b).toHaveAttribute("target", "_blank");
      expect(b).toHaveAttribute("rel", expect.stringContaining("noopener"));
    }
  });

  it("still offers the connect page to someone who already installed it", () => {
    render(<ExtensionPage />);
    expect(screen.getByRole("link", { name: /Already installed\? Connect your account/ })).toHaveAttribute(
      "href",
      "/extension/connect/",
    );
  });

  it("shows what the extension does beyond contact fields", () => {
    render(<ExtensionPage />);
    for (const f of FEATURES) expect(screen.getByRole("heading", { name: f.title })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "LinkedIn Easy Apply" })).toBeInTheDocument();
  });

  it("answers the privacy questions in the FAQ, not in a section of its own", () => {
    render(<ExtensionPage />);
    expect(screen.queryByRole("heading", { name: /What it can see/ })).toBeNull();
    for (const q of [
      "Does it read every page I visit?",
      "Where do the answers it fills come from?",
      "Is my information shared or sold?",
      "How do I disconnect it?",
    ]) {
      expect(FAQ_ITEMS.some((f) => f.q === q)).toBe(true);
      expect(screen.getByText(q)).toBeInTheDocument();
    }
  });

  it("gives every platform card a colour that exists in both themes", () => {
    const { container } = render(<ExtensionPage />);
    const cards = container.querySelectorAll(".ext-ats-card");
    expect(cards.length).toBe(SUPPORTED_ATS.length);
    for (const c of cards) expect(["green", "accent", "amber", "red"]).toContain(c.getAttribute("data-tone"));
  });

  // Each of these was true of an earlier build and is false of the one in the store.
  it("makes none of the claims the released extension has outgrown", () => {
    const { container } = render(<ExtensionPage />);
    const text = container.textContent ?? "";
    for (const stale of [
      /not published yet/i,
      /not supported yet/i,
      /highlights/i,
      /Review, then fill/i,
      /Four application systems/i,
      /every value before it lands/i,
    ]) {
      expect(text).not.toMatch(stale);
    }
    expect(text).toMatch(/never presses Submit/);
  });

  it("never claims the extension submits, in the page copy or the FAQ markup", () => {
    const copy = [...HOW_IT_WORKS.map((s) => s.body), ...FEATURES.map((f) => f.body), ...FAQ_ITEMS.map((f) => f.a)];
    for (const line of copy) expect(line).not.toMatch(/\b(submits|sends) (it|the application|your application) for you\b/i);
    const faq = FAQ_ITEMS.find((f) => f.q.startsWith("Does the extension submit"));
    expect(faq?.a.startsWith("No.")).toBe(true);
  });
});

describe("account settings with no extension connected", () => {
  it("links to the extension page", async () => {
    vi.resetModules();
    vi.doMock("@/lib/apiClient", () => ({
      apiFetch: async () => ({ ok: true, status: 200, json: async () => ({ sessions: [] }) }),
    }));
    const { default: Card } = await import("@/components/ConnectedExtensionsCard");
    render(<Card />);
    const link = await screen.findByRole("link", { name: "Get the Chrome extension" });
    expect(link).toHaveAttribute("href", "/extension");
    expect(within(link.parentElement as HTMLElement).getByText(/No extension is connected/)).toBeInTheDocument();
    vi.doUnmock("@/lib/apiClient");
  });
});
