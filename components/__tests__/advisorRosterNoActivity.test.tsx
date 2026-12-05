/**
 * The admin's roster lists every account. People who signed up and did nothing
 * are shown as "No Activity Yet": on the roster, but not counted as someone to
 * review, and with no View button, because there is nothing of theirs to open.
 *
 * Founder, on a roster showing 79 of 107 accounts: "why is this not updated?"
 */
import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";

vi.mock("@/components/AdminAnalyticsPanel", () => ({ default: () => null }));
vi.mock("@/components/advisor/AdvisorCharts", () => ({
  ScoreTrendChart: () => null,
  CategoryTrendChart: () => null,
  default: () => null,
}));

import {
  CohortOverview,
  inReviewQueue,
  lastActivityLabel,
  needsAttention,
  rosterCountLabel,
  studentStatus,
  type CohortStats,
  type Student,
} from "@/components/AdvisorDashboard";

const scanned: Student = {
  user_id: "scanned", user_email: "scanned@example.com", latest_score: 52, first_score: 52,
  score_delta: 0, latest_at: "2026-11-20T10:00:00Z", analysis_count: 1,
  signed_up_at: "2026-10-01T10:00:00Z", no_activity: false,
};
const tailoredOnly: Student = {
  user_id: "tailored", user_email: "tailored@example.com", latest_score: null,
  latest_at: null, analysis_count: 0, signed_up_at: "2026-10-02T10:00:00Z", no_activity: false,
};
const idle: Student = {
  user_id: "idle", user_email: "idle@example.com", latest_score: null,
  latest_at: null, analysis_count: 0, signed_up_at: "2026-11-01T10:00:00Z", no_activity: true,
};
const idleNoDate: Student = { ...idle, user_id: "idle2", user_email: "idle2@example.com", signed_up_at: null };

function stats(rows: Student[]): CohortStats {
  return {
    student_count: rows.length, analysis_count: 1, avg_overall: 52,
    score_tiers: { low: 0, mid: 1, good: 0, strong: 0 },
    dimension_avgs: {
      readability: 70, atsCompatibility: 70, jobMatch: null, achievementQuality: 70, quantification: 70,
      sectionStructure: 70, languageQuality: 70, technicalBranding: 70,
    } as CohortStats["dimension_avgs"],
    weakest_dims: [], top_issues: [],
    student_roster: rows, generated_at: "2026-11-29T00:00:00Z",
  };
}

function renderRoster(rows: Student[]) {
  render(
    <CohortOverview
      data={stats(rows)}
      globalAdmin={false}
      bugReports={[]}
      bugReportsLoading={false}
      bugReportsError={null}
      onRefreshBugReports={() => {}}
      onRefresh={() => {}}
      onSelectStudent={() => {}}
    />,
  );
}

function rosterRow(email: string): HTMLElement {
  const cells = screen.getAllByText(email);
  const row = cells.map((cell) => cell.closest("tr")).find((tr) => tr !== null);
  if (!row) throw new Error(`no roster row for ${email}`);
  return row as HTMLElement;
}

describe("an account with no activity", () => {
  it("has its own status, apart from someone who has not scanned yet", () => {
    expect(studentStatus(idle)).toBe("No Activity Yet");
    expect(studentStatus(tailoredOnly)).toBe("No Analysis Yet");
    expect(studentStatus(scanned)).toBe("Needs Work");
  });

  it("is not someone needing attention, and is not offered for review", () => {
    expect(needsAttention(idle)).toBe(false);
    expect(inReviewQueue(idle)).toBe(false);
    // the people who were counted before still are
    expect(needsAttention(tailoredOnly)).toBe(true);
    expect(needsAttention(scanned)).toBe(true);
    expect(inReviewQueue(tailoredOnly)).toBe(true);
  });

  it("an older API that never sends the flag changes nothing", () => {
    const legacy: Student = { user_id: "x", latest_score: null, latest_at: null, analysis_count: 0 };
    expect(studentStatus(legacy)).toBe("No Analysis Yet");
    expect(needsAttention(legacy)).toBe(true);
  });

  it("says when it signed up where the others say when they were last active", () => {
    expect(lastActivityLabel(idle)).toBe("Signed up Nov 1, 2026");
    expect(lastActivityLabel(idleNoDate)).toBe("Signed up");
    expect(lastActivityLabel(scanned)).toBe("Nov 20, 2026");
    expect(lastActivityLabel(tailoredOnly)).toBe("—");
  });

  it("is counted on the line above the roster", () => {
    expect(rosterCountLabel([scanned, tailoredOnly, idle, idleNoDate])).toBe("4 students · 2 with no activity yet");
    expect(rosterCountLabel([scanned, tailoredOnly])).toBe("2 students");
    expect(rosterCountLabel([scanned])).toBe("1 student");
  });
});

describe("the roster on the page", () => {
  it("shows the account with its status and sign-up date, and no button", () => {
    renderRoster([scanned, tailoredOnly, idle]);
    const row = rosterRow("idle@example.com");
    expect(within(row).getByText("No Activity Yet")).toBeTruthy();
    expect(within(row).getByText("Signed up Nov 1, 2026")).toBeTruthy();
    expect(within(row).queryByRole("button")).toBeNull();
  });

  it("keeps the button on every other row", () => {
    renderRoster([scanned, tailoredOnly, idle]);
    expect(within(rosterRow("scanned@example.com")).getByRole("button", { name: "Review" })).toBeTruthy();
    expect(within(rosterRow("tailored@example.com")).getByRole("button", { name: "View" })).toBeTruthy();
  });

  it("says how many rows are accounts with no activity", () => {
    renderRoster([scanned, tailoredOnly, idle]);
    expect(screen.getByText("3 students · 1 with no activity yet")).toBeTruthy();
  });

  it("does not count them among students needing attention", () => {
    renderRoster([scanned, tailoredOnly, idle, idleNoDate]);
    const label = screen.getByText("Students Needing Attention");
    const card = label.parentElement as HTMLElement;
    expect(within(card).getByText("2")).toBeTruthy();
  });
});
