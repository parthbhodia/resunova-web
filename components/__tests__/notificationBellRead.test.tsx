/**
 * Opening the bell is reading it.
 *
 * Field report: "it doesn't go on click of bell icon". The red number stayed
 * on the bell after it was opened and only left when each row was clicked
 * through, so the bell looked like it did nothing.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NotificationBell } from "@/components/NotificationBell";
import { notificationFeed, publishNotificationFeed, type ProductNotice } from "@/lib/productNotices";

const persistDismissedNotice = vi.fn(async (_id: string) => {});
vi.mock("@/lib/productNotices", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/productNotices")>();
  return { ...actual, persistDismissedNotice: (id: string) => persistDismissedNotice(id) };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const NOTICE: ProductNotice = {
  id: "announcement:abc",
  title: "Daily job alerts",
  body: "Up to 20 matched jobs in one email a day.",
  href: "/?view=jobs",
  cta: "Turn it on",
};
const OUTCOME = { id: "o1", status: "referred" as const, role: "Backend Engineer", referrerName: "Priya Raman", referrerCompany: "Globex", createdAt: "2026-10-12T15:00:00Z" };

const bell = () => screen.getByRole("button", { name: /^Notifications/ });

describe("opening the bell clears its number", () => {
  beforeEach(() => {
    persistDismissedNotice.mockClear();
    publishNotificationFeed(notificationFeed({ notice: null }));
  });

  it("drops the badge as soon as the panel is opened", async () => {
    publishNotificationFeed(notificationFeed({ notice: NOTICE, outcomeRows: [OUTCOME] }));
    render(<NotificationBell />);
    expect(bell()).toHaveAccessibleName("Notifications, 2 new");
    await userEvent.click(bell());
    expect(bell()).toHaveAccessibleName("Notifications");
    expect(screen.queryByText("2", { selector: "span" })).not.toBeInTheDocument();
  });

  it("keeps the rows on screen while the panel is open, though the notice is now read", async () => {
    publishNotificationFeed(notificationFeed({ notice: NOTICE }));
    render(<NotificationBell />);
    await userEvent.click(bell());
    // Marking it read takes the notice out of the live feed, as the app does.
    act(() => publishNotificationFeed(notificationFeed({ notice: null })));
    expect(screen.getByText("Daily job alerts")).toBeInTheDocument();
    expect(screen.getByText("1 new")).toBeInTheDocument();
  });

  it("writes the product's own notices as read, and leaves referral rows to the inbox", async () => {
    const heard: string[] = [];
    const onDismiss = (e: Event) => heard.push((e as CustomEvent<string>).detail);
    window.addEventListener("rn:dismiss-notice", onDismiss);
    publishNotificationFeed(notificationFeed({ notice: NOTICE, outcomeRows: [OUTCOME] }));
    render(<NotificationBell />);
    await userEvent.click(bell());
    window.removeEventListener("rn:dismiss-notice", onDismiss);
    expect(persistDismissedNotice.mock.calls.map((c) => c[0])).toEqual(["announcement:abc"]);
    expect(heard).toEqual(["announcement:abc"]);
  });

  it("stays clear after closing, for rows already looked at", async () => {
    publishNotificationFeed(notificationFeed({ notice: null, outcomeRows: [OUTCOME] }));
    render(<NotificationBell />);
    await userEvent.click(bell());
    await userEvent.click(bell());
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(bell()).toHaveAccessibleName("Notifications");
  });

  it("counts again when something new arrives", async () => {
    publishNotificationFeed(notificationFeed({ notice: null, outcomeRows: [OUTCOME] }));
    render(<NotificationBell />);
    await userEvent.click(bell());
    await userEvent.click(bell());
    act(() => publishNotificationFeed(notificationFeed({
      notice: null,
      outcomeRows: [OUTCOME, { ...OUTCOME, id: "o2", status: "declined" as const }],
    })));
    expect(bell()).toHaveAccessibleName("Notifications, 2 new");
  });

  it("does nothing to the feed when it is opened empty", async () => {
    render(<NotificationBell />);
    await userEvent.click(bell());
    expect(screen.getByText("You're all caught up.")).toBeInTheDocument();
    expect(persistDismissedNotice).not.toHaveBeenCalled();
  });
});
