import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentType } from "react";

const { mockFetch } = vi.hoisted(() => ({ mockFetch: vi.fn() }));
vi.mock("@/lib/apiClient", () => ({ apiFetch: mockFetch }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const reply = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body }) as unknown as Response;

const ID = "11111111-1111-4111-8111-111111111111";
const DRAFT = {
  id: ID, version: "2026.11.28", title: "Daily job alerts", summary: "Matches by email.", body: null,
  items: [{ kind: "new", text: "A morning email." }], imageUrl: null, imageAlt: null, href: null, cta: null,
  highlight: true, publishedAt: null, createdAt: null, updatedAt: null, status: "draft", readCount: 0,
};

let Panel: ComponentType;

beforeEach(async () => {
  vi.resetModules(); // the panel keeps its last list at module level
  mockFetch.mockReset();
  mockFetch.mockImplementation(async (path: string, init?: RequestInit) => {
    if (path === "/api/admin/release-notes" && init?.method === "POST") return reply(201, { releaseNote: DRAFT });
    if (path.endsWith("/publish")) return reply(200, { releaseNote: { ...DRAFT, status: "published", publishedAt: "2026-11-28T12:00:00+00:00" } });
    return reply(200, { releaseNotes: [DRAFT] });
  });
  Panel = (await import("@/components/ReleaseNotesPanel")).default;
});

const posts = () => mockFetch.mock.calls.filter(([, init]) => init?.method === "POST");

describe("ReleaseNotesPanel", () => {
  it("saves a draft with its tagged items and previews it as users will see it", async () => {
    render(<Panel />);
    await userEvent.type(screen.getByLabelText(/^Title/), "Faster tailoring");
    await userEvent.type(screen.getByLabelText(/^Summary/), "Kept rewrites carry over.");
    await userEvent.type(screen.getByLabelText("Item 1 text"), "Rewrites carry into Use résumé.");
    await userEvent.click(screen.getByRole("button", { name: "Add item" }));
    await userEvent.selectOptions(screen.getByLabelText("Item 2 tag"), "fixed");
    await userEvent.type(screen.getByLabelText("Item 2 text"), "Analyze no longer crashes.");
    expect(document.querySelector("[data-release-note-preview]")).toHaveTextContent("Faster tailoring");

    await userEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(posts()).toHaveLength(1));
    const [path, init] = posts()[0];
    expect(path).toBe("/api/admin/release-notes");
    expect(JSON.parse(String(init?.body))).toMatchObject({
      title: "Faster tailoring",
      items: [{ kind: "new", text: "Rewrites carry into Use résumé." }, { kind: "fixed", text: "Analyze no longer crashes." }],
    });
    expect(await screen.findByText(/Saved as a draft/)).toBeInTheDocument();
  });

  it("refuses an off-site link without sending anything", async () => {
    render(<Panel />);
    await userEvent.type(screen.getByLabelText(/^Title/), "Hi");
    await userEvent.type(screen.getByLabelText(/^Summary/), "There.");
    await userEvent.type(screen.getByLabelText("Item 1 text"), "Thing.");
    await userEvent.type(screen.getByLabelText("Link (optional)"), "https://evil.com");
    await userEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect(await screen.findByText(/Full web addresses are not allowed/)).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
  });

  it("publishes a draft from the list", async () => {
    render(<Panel />);
    await userEvent.click(await screen.findByRole("button", { name: "Publish Daily job alerts" }));
    await waitFor(() => expect(posts().some(([p]) => p === `/api/admin/release-notes/${ID}/publish`)).toBe(true));
    expect(await screen.findByText(/Published\. Signed-in people/)).toBeInTheDocument();
  });
});
