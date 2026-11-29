/**
 * The rail's active item is a tint, and the rest of the rail did not move.
 *
 * The active item used to be `bg-[var(--text)]` with an elevation-2 shadow: a
 * near-white slab measuring 17.4:1 against the rail, to state a fact the
 * reader already knows. It was the loudest thing on the screen, louder than
 * the brand mark above it and than the workspace to its right.
 *
 * ⚠️ HALF OF THIS FILE GUARDS AN ABSENCE, which is the half that matters.
 * Direction A was chosen over two roomier ones because the rail is at
 * capacity: nine buttons plus the quota, Upgrade and the avatar need 629px of
 * a 760px column, so adding air pushes it past a laptop and the item list
 * starts scrolling. Air is therefore a decision, not a tidy-up, and the
 * geometry pins below turn red on the edit that would make it quietly.
 *
 * ⚠️ AND WHY IT ASSERTS ON CLASS NAMES. jsdom does no layout, so a tint and a
 * gap are not observable as pixels. The class IS the claim here; a source scan
 * could not tell a className on the right element from one anywhere in the
 * file.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-shell/AppSidebar";
import { RAIL_WIDTH } from "@/components/app-shell/nav-config";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/",
}));

beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});

function renderRail() {
  const { container } = render(
    <SidebarProvider>
      <AppSidebar
        active="home"
        onSwitchView={vi.fn()}
        onTemplateBuilderPage={false}
        onInterviewPrepPage={false}
        builderActive={false}
        navBuilderSubflow="tailor"
        advisorAllowed={false}
        isUmbc={false}
        theme="light"
        onToggleTheme={vi.fn()}
        userInitial="T"
        onHistoryOpenChange={vi.fn()}
        onGoBuilderFlow={vi.fn()}
        onSignOut={vi.fn()}
      />
    </SidebarProvider>,
  );
  const rows = Array.from(container.querySelectorAll<HTMLElement>("[data-rail]"));
  const active = rows.filter((r) => r.hasAttribute("data-active"));
  return { container, rows, active };
}

describe("the active rail item is a tint, not a slab", () => {
  it("lights exactly one destination", () => {
    // Without this the assertions below could be reading any row, or none.
    const { active } = renderRail();
    expect(active).toHaveLength(1);
    expect(active[0].getAttribute("data-rail")).toBe("home");
  });

  it("paints it with the tint-and-ink pair", () => {
    const { active } = renderRail();
    expect(active[0].className).toContain("bg-[var(--accent-bg)]");
    expect(active[0].className).toContain("text-[var(--accent-ink)]");
  });

  it("does not paint it as a near-white slab with a shadow", () => {
    // The shipped defect, pinned by its absence: `--text` as a background is
    // the theme's text colour used as a fill, and the elevation under it is
    // what made the rail read as a wall rather than a list.
    const { active } = renderRail();
    expect(active[0].className).not.toContain("bg-[var(--text)]");
    expect(active[0].className).not.toContain("text-[var(--bg)]");
    expect(active[0].className).not.toMatch(/shadow-\[var\(--md-elevation/);
  });

  it("leaves the resting items exactly as they were", () => {
    // Quieting the active state is only honest if the contrast between it and
    // the rest did not come from dimming the rest.
    const { rows, active } = renderRail();
    const resting = rows.filter((r) => r !== active[0]);
    expect(resting.length).toBeGreaterThan(5);
    for (const row of resting) {
      expect(row.className).toContain("text-[var(--muted)]");
      expect(row.className).toContain("md-state-layer");
      expect(row.className).not.toContain("bg-[var(--accent-bg)]");
    }
  });
});

describe("the rail did not grow", () => {
  it("keeps the 44px floor and today's spacing on every item", () => {
    const { rows } = renderRail();
    for (const row of rows) {
      expect(row.className).toContain("min-h-[44px]");
      expect(row.className).toContain("gap-0.5");
      expect(row.className).toContain("px-1");
      expect(row.className).toContain("py-1.5");
    }
  });

  it("still separates the two groups with the hairline, not with headings", () => {
    // Named groups are direction B and cost ~80px of height. Adding them is a
    // decision about what leaves the rail, so it may not arrive as a tidy-up.
    // ⚠️ SCOPED TO THE NAV ON PURPOSE. There are two RailRules — one between
    // the groups and one above the footer — so a document-wide query finds the
    // footer's and passes with the group separator deleted. That mutant
    // survived the first run.
    const { container } = renderRail();
    const nav = container.querySelector('nav[aria-label="Primary"]')!;
    expect(nav).not.toBeNull();
    expect(nav.querySelectorAll(".h-px.w-8")).toHaveLength(1);
    expect(screen.queryByText("Make")).not.toBeInTheDocument();
    expect(screen.queryByText("Apply")).not.toBeInTheDocument();
  });

  it("states its width in px, because what it has to fit is measured in px", () => {
    // "6rem" rendered 84px against this app's 14px root while its own comment
    // reasoned about 96 — the same trap as `size-11` being a 38.5px target.
    expect(RAIL_WIDTH).toBe("84px");
    expect(RAIL_WIDTH).not.toMatch(/rem|em$/);
  });
});
