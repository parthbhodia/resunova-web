import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const { mockFetch, push } = vi.hoisted(() => ({ mockFetch: vi.fn(), push: vi.fn() }));
vi.mock("@/lib/apiClient", () => ({ apiFetch: mockFetch }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

import { PROMPT_FIRST_DELAY_MS, UnreadDot, WhatsNewHost } from "@/components/WhatsNew";
import { EMPTY_STATE, openWhatsNew, setReleaseNotesState } from "@/lib/releaseNotes";

const reply = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body }) as unknown as Response;

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const NOTES = [
  { id: A, version: "2026.11.28", title: "Daily job alerts", summary: "Your 20 best new matches by email.",
    items: [{ kind: "new", text: "A morning email." }, { kind: "fixed", text: "The H-1B badge is right again." }],
    highlight: true, publishedAt: "2026-11-28T12:00:00+00:00", read: false, href: "/?view=jobs", cta: "Turn it on" },
  { id: B, version: "2026.11.14", title: "Refer candidates", summary: "Share a private link.",
    items: [{ kind: "improved", text: "The inbox shows each step." }],
    highlight: false, publishedAt: "2026-11-14T12:00:00+00:00", read: true },
];

const readPosts = () =>
  mockFetch.mock.calls
    .filter(([path]) => path === "/api/release-notes/read")
    .map(([, init]) => JSON.parse(String(init.body)));

function serve(promptId: string | null) {
  mockFetch.mockImplementation(async (path: string) => {
    if (path === "/api/release-notes") return reply(200, { notes: NOTES, unreadCount: 1, promptId });
    return reply(200, { unreadCount: 0, marked: 1 });
  });
}

beforeEach(() => {
  mockFetch.mockReset();
  push.mockReset();
  setReleaseNotesState(EMPTY_STATE);
  window.sessionStorage.clear();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("What's new", () => {
  it("shows the dot while a note is unread, and closing the panel marks what it showed as read", async () => {
    serve(null);
    render(<><WhatsNewHost userId="u1" /><div className="relative"><UnreadDot /></div></>);
    await waitFor(() => expect(screen.getByTestId("whats-new-dot")).toBeInTheDocument());

    act(() => openWhatsNew());
    expect(await screen.findByText("Daily job alerts")).toBeInTheDocument();
    expect(screen.getByText("Refer candidates")).toBeInTheDocument();
    expect(screen.getAllByTestId("whats-new-note")[0]).toHaveTextContent("Unread");
    expect(readPosts()).toEqual([]); // opening alone sends nothing

    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(readPosts()).toEqual([{ ids: [A], source: "panel" }]));
    expect(screen.queryByTestId("whats-new-dot")).toBeNull();
  });

  it("the upgrade prompt opens once; Not now counts as read", async () => {
    serve(A);
    render(<WhatsNewHost userId="u1" />);
    const prompt = await screen.findByTestId("whats-new-prompt", {}, { timeout: PROMPT_FIRST_DELAY_MS + 2000 });
    expect(prompt).toHaveTextContent("Daily job alerts");
    expect(prompt).toHaveTextContent("In this release: 1 new, 1 fixed.");
    await userEvent.click(screen.getByRole("button", { name: "Not now" }));
    await waitFor(() => expect(readPosts()).toEqual([{ ids: [A], source: "prompt" }]));
    await waitFor(() => expect(screen.queryByTestId("whats-new-prompt")).toBeNull());
  });

  it("the prompt stays away in a session that already showed an announcement card", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    window.sessionStorage.setItem("rn_notice_shown_session_v1", "1");
    serve(A);
    render(<WhatsNewHost userId="u1" />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(PROMPT_FIRST_DELAY_MS + 60_000);
    });
    expect(screen.queryByTestId("whats-new-prompt")).toBeNull();
  });

  it("a failed read shows nothing at all", async () => {
    mockFetch.mockResolvedValue(reply(503, { error: "not_set_up" }));
    render(<><WhatsNewHost userId="u1" /><div className="relative"><UnreadDot /></div></>);
    await waitFor(() => expect(mockFetch).toHaveBeenCalled());
    expect(screen.queryByTestId("whats-new-dot")).toBeNull();
  });

  it("the note's button goes to its in-app page", async () => {
    serve(null);
    render(<WhatsNewHost userId="u1" />);
    await waitFor(() => expect(mockFetch).toHaveBeenCalled());
    await waitFor(() => act(() => openWhatsNew()));
    await userEvent.click(await screen.findByRole("button", { name: "Turn it on" }));
    expect(push).toHaveBeenCalledWith("/?view=jobs");
  });
});
