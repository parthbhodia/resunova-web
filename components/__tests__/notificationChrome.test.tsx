/**
 * The notification chrome: two measured defects and three affordances.
 *
 * ⚠️ WHY SOME OF THIS ASSERTS ON CLASS NAMES. jsdom does no layout, so a hit
 * area and a border colour are not observable as geometry or as a computed
 * pixel. The class IS the claim here, and the alternative — a source scan —
 * cannot tell a className on the right element from one anywhere in the file.
 *
 * ⚠️ AND WHY THE NUMBERS LOOK ODD. This app sets `html, body { font-size:
 * 14px }`, so every Tailwind rem utility renders 12.5% smaller than the utility
 * name suggests: `size-11` is 38.5px, not 44, and `size-8` is 28px, not 32. A
 * hit-area floor written in rem is not the number it looks like, which is why
 * these are px.
 */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FeedbackToastCard } from "@/components/FeedbackToastCard";
import { NotificationBell } from "@/components/NotificationBell";
import { notificationFeed, publishNotificationFeed, type ProductNotice } from "@/lib/productNotices";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

const DATED: ProductNotice = {
  id: "announcement:abc",
  title: "Daily job alerts",
  body: "Up to 20 matched jobs in one email a day.",
  href: "/?view=jobs",
  cta: "Turn it on",
  at: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
};

const UNDATED: ProductNotice = { ...DATED, id: "code-notice", at: undefined };

const openBell = async (feed: Parameters<typeof notificationFeed>[0]) => {
  publishNotificationFeed(notificationFeed(feed));
  const view = render(<NotificationBell />);
  await userEvent.click(screen.getByRole("button", { name: /Notifications/ }));
  return view;
};

describe("the bell's border and badge are tokens, not hardcoded colours", () => {
  it("borders with --border, never a black hairline", async () => {
    // `border-black/10` was black in BOTH themes: on a dark card it is black
    // on near-black, so the border is there and nobody can see it. That reads
    // as a flat-looking component rather than as a mistake, which is why it
    // survived.
    const { container } = await openBell({ notice: DATED });
    const button = screen.getByRole("button", { name: /Notifications/ });
    expect(button.className).toContain("border-border");
    expect(button.className).not.toContain("border-black");
    const panel = container.querySelector('[role="menu"]')!;
    expect(panel.className).not.toContain("border-black");
    expect(panel.className).toContain("border-border");
  });

  it("paints the unread count with the tint-and-ink pair that passes AA", async () => {
    // White on #ef4444 measures 3.76:1. The badge is 10px bold, which is not
    // large text, so the bar is 4.5. --red-ink + --on-fill is 8.31:1 light and
    // 10.03:1 dark, by construction rather than by luck.
    // Read before the bell is opened: opening it clears the badge.
    publishNotificationFeed(notificationFeed({ notice: DATED }));
    render(<NotificationBell />);
    const badge = screen.getByText("1", { selector: "span" });
    expect(badge.className).toContain("bg-[var(--red-ink)]");
    expect(badge.className).toContain("text-[var(--on-fill)]");
    expect(badge.className).not.toContain("#ef4444");
    expect(badge.className).not.toContain("text-white");
  });

  it("clears the 44px hit floor on a control that floats over the whole app", async () => {
    await openBell({ notice: DATED });
    const button = screen.getByRole("button", { name: /Notifications/ });
    expect(button.className).toContain("size-[44px]");
    // size-11 would be 38.5px here. See the header.
    expect(button.className).not.toMatch(/\bsize-11\b/);
  });
});

describe("a bell row says what kind of thing it is and when", () => {
  it("draws a kind chip per row", async () => {
    const { container } = await openBell({
      notice: DATED,
      outcomeRows: [{ id: "o1", status: "referred", role: "Backend", referrerName: "Priya", referrerCompany: "Globex", createdAt: new Date().toISOString() }],
    });
    const rows = container.querySelectorAll('[role="menuitem"]');
    expect(rows).toHaveLength(2);
    // The announcement's chip is the accent tint-and-ink pair; the referral's
    // is the neutral. Deliberately NOT green: "Referral declined" is one of
    // the rows that would wear it.
    expect(rows[0].innerHTML).toContain("var(--accent-bg)");
    expect(rows[1].innerHTML).not.toContain("var(--accent-bg)");
    expect(rows[1].innerHTML).toContain("bg-muted");

    // ⚠️ THE ASSERTIONS ABOVE ARE BLIND TO WHETHER A GLYPH IS DRAWN. Replacing
    // every icon with {null} leaves the tinted wrapper and its classes, so it
    // passes all of them — a mutation doing exactly that survived the first
    // run. The chip's whole job is the glyph; the tint is how you tell two
    // apart.
    const glyphs = Array.from(rows).map((row) => row.querySelector("span svg"));
    expect(glyphs[0]).not.toBeNull();
    expect(glyphs[1]).not.toBeNull();
    // They must DIFFER, or the chip carries a colour and no information.
    expect(glyphs[0]!.innerHTML).not.toBe(glyphs[1]!.innerHTML);
  });

  it("never tints a referral row red or green, whichever way it went", async () => {
    const { container } = await openBell({
      notice: null,
      outcomeRows: [
        { id: "o1", status: "referred", role: "Backend", referrerName: "Priya", referrerCompany: "Globex", createdAt: new Date().toISOString() },
        { id: "o2", status: "declined", role: "Data", referrerName: "Sam", referrerCompany: "Initech", createdAt: new Date().toISOString() },
      ],
    });
    const rows = container.querySelectorAll('[role="menuitem"]');
    expect(rows).toHaveLength(2);
    // ⚠️ ASSERTED ON THE CHIP'S CLASS LIST, NOT THE ROW'S innerHTML. The first
    // version of this test scanned the whole row for "red" and failed on the
    // word "referred" in its own copy — a guard reading prose as a colour,
    // which would have passed or failed for reasons unrelated to the tint.
    const chips = Array.from(rows).map((row) => row.querySelector("span")!.className);
    for (const chip of chips) {
      expect(chip).not.toMatch(/green|destructive|--red-ink/);
    }
    // Good news and bad news get the SAME chip, because the icon marks kind
    // and the title carries the verdict. A green glyph beside "Referral
    // declined" is the failure this guards.
    expect(chips[0]).toBe(chips[1]);
  });

  it("shows a relative time when the row has one", async () => {
    await openBell({ notice: DATED });
    expect(screen.getByText("3h ago")).toBeInTheDocument();
  });

  it("shows NO time when the row genuinely has none", async () => {
    // A notice written in code has no date, and the rewards row stands for N
    // awards. Rendering `now` for either would be the one fabrication a
    // notification cannot afford.
    await openBell({ notice: UNDATED, rewardUnread: 2, rewardDays: 20 });
    const rows = screen.getAllByRole("menuitem");
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row.textContent).not.toMatch(/ago|Yesterday|Just now/);
    }
  });

  it("counts the unread in the panel header too", async () => {
    await openBell({ notice: DATED, rewardUnread: 2, rewardDays: 20 });
    expect(screen.getByText("3 new")).toBeInTheDocument();
  });

  it("keeps the panel wide enough that the chip does not squeeze the text", async () => {
    // 20rem is 280px here, and the chip plus its gap is 39px — so leaving the
    // frame alone would have made the text column NARROWER than before the
    // chip existed. 320px keeps it at 260px, within a pixel of today.
    const { container } = await openBell({ notice: DATED });
    expect(container.querySelector('[role="menu"]')!.className).toContain("320px");
  });
});

describe("the announcement toast does not wear the system-message glyph", () => {
  const circles = (root: HTMLElement) => root.querySelectorAll("circle").length;

  it("draws a bell for an announcement and a circle-i for a notice", () => {
    // `info` is right for "Sign in required" and wrong for product news: the
    // same glyph for both means the one worth reading looks like the one
    // readers learned to dismiss. The ⓘ is built from circles; the bell is not.
    const info = render(<FeedbackToastCard embedded variant="info" title="Sign in required" />);
    expect(circles(info.container as HTMLElement)).toBeGreaterThan(0);
    info.unmount();

    const announcement = render(<FeedbackToastCard embedded variant="announcement" title="Daily job alerts" />);
    expect(circles(announcement.container as HTMLElement)).toBe(0);
  });

  it("gives the dismiss control a real 44px target without moving the glyph", () => {
    render(<FeedbackToastCard embedded variant="announcement" title="Daily job alerts" onDismiss={() => {}} />);
    const dismiss = screen.getByRole("button", { name: "Dismiss" });
    expect(dismiss.className).toContain("size-[44px]");
    // size-8 was 28px, not the 32 it reads as. The offsets are recomputed so
    // the X stays where it was: 28/2 − 3.5 = 10.5px in, now 44/2 − 12 = 10px.
    expect(dismiss.className).not.toMatch(/\bsize-8\b/);
    expect(dismiss.className).toContain("-mr-[12px]");
    expect(dismiss.className).toContain("-mt-[12px]");
  });
});
