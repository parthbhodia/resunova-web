/**
 * Share on a card with no hosted PDF sends the card's page, and the API turns
 * it into the PDF the link shows. A card with a PDF sends no page at all.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const apiFetch = vi.hoisted(() => vi.fn());
// jsdom has no ResizeObserver; the popover only uses it to follow the button.
vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
vi.mock("@/lib/apiClient", () => ({ apiFetch }));

import ShareButton from "@/components/ShareButton";

function ok(body: unknown) {
  return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
}

afterEach(() => {
  cleanup();
  apiFetch.mockReset();
});

describe("Share on a card with no PDF", () => {
  it("renders the page and sends it with the share request", async () => {
    apiFetch.mockResolvedValueOnce(ok({ shortid: "abc12345", pdf_url: "https://cdn.example/x.pdf" }));
    const renderHtml = vi.fn(async () => "<!DOCTYPE html><html><body>Jane</body></html>");
    render(<ShareButton folder="builder-d1" pdfUrl={null} userId="u1" renderHtml={renderHtml} />);
    fireEvent.click(screen.getByRole("button", { name: /share/i }));
    await waitFor(() => expect(apiFetch).toHaveBeenCalled());
    expect(renderHtml).toHaveBeenCalledTimes(1);
    const [path, init] = apiFetch.mock.calls[0];
    expect(path).toBe("/api/share/builder-d1");
    expect(JSON.parse(init.body as string).html).toContain("Jane");
    expect(await screen.findByDisplayValue(/\/r\/\?id=abc12345/)).toBeTruthy();
  });

  it("sends no page when the card already has a PDF", async () => {
    apiFetch.mockResolvedValueOnce(ok({ shortid: "abc12345" }));
    const renderHtml = vi.fn(async () => "<html></html>");
    render(<ShareButton folder="acme" pdfUrl="https://cdn.example/acme.pdf" userId="u1" renderHtml={renderHtml} />);
    fireEvent.click(screen.getByRole("button", { name: /share/i }));
    await waitFor(() => expect(apiFetch).toHaveBeenCalled());
    expect(renderHtml).not.toHaveBeenCalled();
    expect(JSON.parse(apiFetch.mock.calls[0][1].body as string).html).toBeUndefined();
  });

  it("shows why when the page cannot be drawn, without calling the API", async () => {
    const renderHtml = vi.fn(async () => { throw new Error("This item has nothing to share yet."); });
    render(<ShareButton folder="builder-d1" pdfUrl={null} userId="u1" renderHtml={renderHtml} />);
    fireEvent.click(screen.getByRole("button", { name: /share/i }));
    expect(await screen.findByText(/nothing to share yet/)).toBeTruthy();
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it("refuses a link with no PDF from an API that ignored the page", async () => {
    apiFetch.mockResolvedValueOnce(ok({ shortid: "dead0001", pdf_url: "" }));
    render(<ShareButton folder="google_run" pdfUrl={null} userId="u1" renderHtml={async () => "<html></html>"} />);
    fireEvent.click(screen.getByRole("button", { name: /share/i }));
    expect(await screen.findByText(/server update/)).toBeTruthy();
    expect(screen.queryByDisplayValue(/dead0001/)).toBeNull();
  });
});
