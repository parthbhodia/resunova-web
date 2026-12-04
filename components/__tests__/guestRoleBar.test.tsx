import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import GuestRoleBar from "@/components/jobs/GuestRoleBar";
import { guestRoleChips, guestRoleSelection, POPULAR_GUEST_ROLES } from "@/lib/guestRoleBar";
import { ROLE_SUGGESTIONS } from "@/lib/jobsTaxonomy";

describe("guestRoleSelection", () => {
  const prev = {
    role: "", titleTerms: [], location: "Austin, TX", locationTerms: ["austin"], workModel: "", seniority: "entry",
  };

  it("searches a known role by all its title words and keeps the place and level", () => {
    const sel = guestRoleSelection("data analyst", prev);
    expect(sel.role).toBe("Data Analyst");
    expect(sel.titleTerms).toEqual(["data analyst", "business analyst", "bi analyst"]);
    expect(sel.location).toBe("Austin, TX");
    expect(sel.locationTerms).toEqual(["austin"]);
    expect(sel.seniority).toBe("entry");
  });

  it("searches an unknown role as typed", () => {
    const sel = guestRoleSelection("  barista   trainer ", null);
    expect(sel.role).toBe("barista trainer");
    expect(sel.titleTerms).toEqual(["barista trainer"]);
  });

  it("blank text clears the role and keeps the rest", () => {
    const sel = guestRoleSelection(" ", { ...prev, role: "Accountant", titleTerms: ["accountant"] });
    expect(sel.role).toBe("");
    expect(sel.titleTerms).toEqual([]);
    expect(sel.location).toBe("Austin, TX");
  });
});

describe("guestRoleChips", () => {
  it("offers roles from several fields before anything is typed", () => {
    expect(guestRoleChips("")).toEqual([...POPULAR_GUEST_ROLES]);
    expect(POPULAR_GUEST_ROLES).toContain("Registered Nurse");
    expect(POPULAR_GUEST_ROLES).toContain("Accountant");
  });

  it("every popular chip is a role the taxonomy knows, so it searches all its titles", () => {
    const labels = new Set(ROLE_SUGGESTIONS.map((r) => r.label));
    for (const r of POPULAR_GUEST_ROLES) expect(labels.has(r)).toBe(true);
  });

  it("narrows to matching roles as the visitor types", () => {
    expect(guestRoleChips("nurse")).toContain("Registered Nurse");
    expect(guestRoleChips("nurse")).not.toContain("Software Engineer");
  });
});

describe("GuestRoleBar", () => {
  it("asks the one question and picks a role from a chip", () => {
    const onPick = vi.fn();
    render(<GuestRoleBar currentRole="" onPick={onPick} />);
    expect(screen.getByRole("searchbox", { name: "What role are you looking for?" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Registered Nurse" }));
    expect(onPick).toHaveBeenCalledWith("Registered Nurse");
  });

  it("picks what was typed on submit and does nothing on an empty box", () => {
    const onPick = vi.fn();
    render(<GuestRoleBar currentRole="" onPick={onPick} />);
    const btn = screen.getByRole("button", { name: "Show jobs" }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    fireEvent.change(screen.getByRole("searchbox", { name: "What role are you looking for?" }), { target: { value: "barista" } });
    fireEvent.click(btn);
    expect(onPick).toHaveBeenCalledWith("barista");
  });

  it("once answered, says what the feed shows and offers a way back to all jobs", () => {
    const onPick = vi.fn();
    render(<GuestRoleBar currentRole="Accountant" onPick={onPick} />);
    expect(screen.getByText("Accountant")).toBeTruthy();
    expect(screen.queryByRole("searchbox")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    expect(screen.getByRole("searchbox", { name: "What role are you looking for?" })).toBeTruthy();
    expect(onPick).not.toHaveBeenCalled();
  });

  it("Show all jobs clears the role", () => {
    const onPick = vi.fn();
    render(<GuestRoleBar currentRole="Accountant" onPick={onPick} />);
    fireEvent.click(screen.getByRole("button", { name: "Show all jobs" }));
    expect(onPick).toHaveBeenCalledWith("");
  });

  it("is mounted for signed-out visitors only, above the feed (source pin: JobsFeed is not rendered in unit tests)", () => {
    const src = readFileSync(path.join(__dirname, "..", "JobsFeed.tsx"), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    expect(src).toMatch(/!listMode && guest && \(state\.status === "ready" \|\| state\.status === "loading"\) && \(\s*<GuestRoleBar/);
    expect(src).toMatch(/onPick=\{\(role\) => submitBrowse\(guestRoleSelection\(role, browseSel\)\)\}/);
  });
});
