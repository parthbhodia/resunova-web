// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const upsertUserProfile = vi.fn(async () => undefined);
const apiFetch = vi.fn(async (_path: string) => ({ ok: true, json: async () => ({ count: 7 }) }));
vi.mock("@/lib/supabase", () => ({ upsertUserProfile: (...a: unknown[]) => upsertUserProfile(...(a as [])) }));
vi.mock("@/lib/apiClient", () => ({ apiFetch: (path: string) => apiFetch(path) }));

import JobSearchActivationWidget from "@/components/JobSearchActivationWidget";
import JobsOnboardingWizard from "@/components/JobsOnboardingWizard";

/**
 * Field report, 2026-12-01: "on the job intro cards i didnt see any option to
 * search the role; anika tried for fashion designer but couldnt find any".
 */
beforeEach(() => {
  localStorage.clear();
  upsertUserProfile.mockClear();
  apiFetch.mockClear();
});
afterEach(cleanup);

const chips = () =>
  screen
    .getAllByRole("button")
    .map((b) => (b.textContent ?? "").replace(/^✓\s*/, "").trim())
    .filter((t) => t && t !== "×"); // the card's own close button

describe("the job card shown after a scan", () => {
  it("has a search box for the role", () => {
    render(<JobSearchActivationWidget onActivated={() => {}} onSkip={() => {}} />);
    expect(screen.getByRole("searchbox", { name: "Search or type any role" })).toBeTruthy();
  });

  it("offers the titles from the scanned résumé first", () => {
    render(
      <JobSearchActivationWidget
        resumeRoles={["Fashion Designer", "Assistant Designer"]}
        onActivated={() => {}}
        onSkip={() => {}}
      />,
    );
    expect(chips().slice(0, 2)).toEqual(["Fashion Designer", "Assistant Designer"]);
  });

  it("narrows the chips to what is typed", () => {
    render(<JobSearchActivationWidget onActivated={() => {}} onSkip={() => {}} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "fashion" } });
    expect(chips()).toContain("Fashion / Apparel Designer");
    expect(chips()).not.toContain("Software Engineer");
  });

  it("lets any typed role be added, and saves it", async () => {
    const onActivated = vi.fn<(roles: string, locations: string) => void>();
    render(<JobSearchActivationWidget onActivated={onActivated} onSkip={() => {}} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Pastry Chef" } });
    fireEvent.click(screen.getByRole("button", { name: "Add “Pastry Chef”" }));
    expect(chips()).toContain("Pastry Chef");

    fireEvent.click(screen.getByRole("button", { name: /find my jobs|save|show/i }));
    await waitFor(() => expect(onActivated).toHaveBeenCalled());
    expect(onActivated.mock.calls[0][0]).toBe("Pastry Chef");
    expect(upsertUserProfile).toHaveBeenCalledWith(expect.objectContaining({ roles: "Pastry Chef" }));
  });

  it("saves a picked preset as title words the API can match", async () => {
    const onActivated = vi.fn<(roles: string, locations: string) => void>();
    render(<JobSearchActivationWidget onActivated={onActivated} onSkip={() => {}} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "fashion" } });
    fireEvent.click(screen.getByRole("button", { name: "Fashion / Apparel Designer" }));
    fireEvent.click(screen.getByRole("button", { name: /find my jobs|save|show/i }));
    await waitFor(() => expect(onActivated).toHaveBeenCalled());
    expect(onActivated.mock.calls[0][0]).toBe("fashion designer, apparel designer, technical designer");
  });

  it("adds the typed role on Enter", () => {
    render(<JobSearchActivationWidget onActivated={() => {}} onSkip={() => {}} />);
    const box = screen.getByRole("searchbox");
    fireEvent.change(box, { target: { value: "Pattern Maker" } });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(chips()).toContain("Pattern Maker");
  });

  it("does not offer to add a role that is already a chip", () => {
    render(<JobSearchActivationWidget onActivated={() => {}} onSkip={() => {}} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "registered nurse" } });
    expect(screen.queryByRole("button", { name: /^Add / })).toBeNull();
    expect(chips()).toContain("Registered Nurse");
  });
});

describe("where the card is mounted", () => {
  it("is handed the scanned résumé's titles", () => {
    // AnalyzeImprovementPlan is not mounted by a unit test; without this line
    // the card works and never shows the person's own titles.
    const src = readFileSync(join(process.cwd(), "components/analyze/AnalyzeImprovementPlan.tsx"), "utf8");
    expect(src).toContain("resumeRoles={rolesFromResume(result?.structuredResume)}");
  });
});

describe("the job wizard's role step", () => {
  const open = (typed: string) => {
    const onBrowse = vi.fn();
    render(<JobsOnboardingWizard onBrowse={onBrowse} onResumeUploadStart={() => {}} />);
    const box = screen.getByPlaceholderText(/Any role/);
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: typed } });
    return { onBrowse, box };
  };

  it("always lists the typed role as something to pick", () => {
    open("Pastry Chef");
    expect(screen.getByText("Search job titles for this")).toBeTruthy();
    expect(screen.getAllByText("Pastry Chef").length).toBeGreaterThan(0);
  });

  it("lists the fashion preset for the search that found nothing", () => {
    open("fashion designer");
    expect(screen.getByText("Fashion / Apparel Designer")).toBeTruthy();
  });

  it("does not repeat a preset as a typed row", () => {
    open("Registered Nurse");
    expect(screen.queryByText("Search job titles for this")).toBeNull();
  });

  it("searches the whole preset when the typed role is one of its title words", async () => {
    open("fashion designer");
    fireEvent.mouseDown(screen.getByText("Search job titles for this"));
    fireEvent.click(screen.getByText("Search job titles for this"));
    await waitFor(() =>
      expect(apiFetch.mock.calls.map((c) => String(c[0])).some((u) => u.includes("title_any=fashion+designer%7Capparel+designer"))).toBe(true),
    );
  });

  it("searches job titles for a typed role once it is picked", async () => {
    open("Pastry Chef");
    fireEvent.mouseDown(screen.getByText("Search job titles for this"));
    fireEvent.click(screen.getByText("Search job titles for this"));
    await waitFor(() =>
      expect(apiFetch.mock.calls.map((c) => String(c[0])).some((u) => u.includes("title_any=pastry+chef"))).toBe(true),
    );
  });
});
