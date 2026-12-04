import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen } from "@testing-library/react";
import { GhostChip, GhostDetail, GhostFactsLine } from "@/components/jobs/GhostJobSignals";
import { ghostFacts, ghostLabel, ghostTone, type GhostSignals } from "@/lib/ghostJob";

function g(over: Partial<GhostSignals> = {}): GhostSignals {
  return {
    level: null, kinds: [], reasons: [], openSince: null, openDays: 10,
    dateRefreshedAt: null, reposts: 0, repostedSince: null, ...over,
  };
}

describe("ghostFacts", () => {
  it("says nothing about a fresh job", () => {
    expect(ghostFacts(g())).toEqual([]);
    expect(ghostFacts(null)).toEqual([]);
  });

  it("states open time as a lower bound, from 60 days", () => {
    expect(ghostFacts(g({ openDays: 59 }))).toEqual([]);
    expect(ghostFacts(g({ openDays: 125 }))).toEqual(["Open 4+ months"]);
  });

  it("counts earlier postings with the date of the first", () => {
    expect(ghostFacts(g({ reposts: 1, repostedSince: "2026-08-05T10:00:00+00:00" }))).toEqual(["Reposted once since Aug 5"]);
    expect(ghostFacts(g({ reposts: 3, repostedSince: "2026-08-05T10:00:00+00:00" }))).toEqual(["Reposted 3 times since Aug 5"]);
  });

  it("names a refreshed date and a talent-pool title", () => {
    const facts = ghostFacts(g({ dateRefreshedAt: "2026-11-10", kinds: ["talent_pool"] }));
    expect(facts).toEqual(["Date refreshed Nov 10", "Talent pool, not a specific opening"]);
  });
});

describe("label and tone", () => {
  it("maps each level to its words and an ink-on-tint pair", () => {
    expect(ghostLabel(g({ level: "likely" }))).toBe("Likely a ghost job");
    expect(ghostLabel(g({ level: "most_likely" }))).toBe("Most likely a ghost job");
    expect(ghostLabel(g())).toBeNull();
    expect(ghostTone("likely")).toEqual({ bg: "var(--amber-bg)", ink: "var(--amber-ink)" });
    expect(ghostTone("most_likely")).toEqual({ bg: "var(--red-bg)", ink: "var(--red-ink)" });
    expect(ghostTone(null)).toBeNull();
  });
});

describe("GhostChip", () => {
  it("renders nothing without a label, and never a 'real job' badge in its place", () => {
    const { container } = render(<GhostChip ghost={g({ openDays: 200, reposts: 1 })} />);
    expect(container.textContent).toBe("");
  });

  it("renders the label with its facts as the hover text", () => {
    render(<GhostChip ghost={g({ level: "likely", kinds: ["long_open"], openDays: 130 })} />);
    const chip = screen.getByText("Likely a ghost job");
    expect(chip.getAttribute("data-ghost-level")).toBe("likely");
    expect(chip.getAttribute("title")).toBe("Open 4+ months");
  });
});

describe("GhostFactsLine and GhostDetail", () => {
  it("shows the facts joined, or nothing", () => {
    const { container, rerender } = render(<GhostFactsLine ghost={g()} />);
    expect(container.textContent).toBe("");
    rerender(<GhostFactsLine ghost={g({ openDays: 95, reposts: 2, repostedSince: "2026-08-05" })} />);
    expect(container.textContent).toBe("Open 3+ months · Reposted 2 times since Aug 5");
  });

  it("detail says where the facts come from", () => {
    render(<GhostDetail ghost={g({ level: "most_likely", kinds: ["long_open", "talent_pool"], openDays: 100 })} />);
    expect(screen.getByText("Most likely a ghost job")).toBeTruthy();
    expect(screen.getByText(/our own records of this listing/)).toBeTruthy();
  });
});

describe("wiring", () => {
  const feed = readFileSync(join(__dirname, "../JobsFeed.tsx"), "utf8");

  it("puts the label and facts on the feed card", () => {
    expect(feed).toContain("<GhostFactsLine ghost={job.ghost} />");
    expect(feed).toContain("<GhostChip ghost={job.ghost} />");
  });

  it("sends the 90-day filter to the API and keeps it with the other filters", () => {
    expect(feed).toContain('if (hideLongOpen) entries.push(["hide_long_open", "1"]);');
    expect(feed).toContain('put("open90", "1", hideLongOpen);');
    expect(feed).toContain("setHideLongOpen(!!f.hideLongOpen);");
    expect(feed).toMatch(/setCitizenship\("any"\); setHideLongOpen\(false\); setCompanyFilter/);
  });
});

describe("signed-out readers", () => {
  const detail = readFileSync(join(__dirname, "../JobDetail.tsx"), "utf8");
  const feed = readFileSync(join(__dirname, "../JobsFeed.tsx"), "utf8");

  it("job details show a locked row instead of the ghost-job facts", () => {
    expect(detail).toMatch(/signedIn === false \? \(\s*<JobFact label="Job activity">\s*<LockedGhostCheck onSignIn=\{onGhostSignIn\} \/>/);
    expect(detail).toContain('onGhostSignIn={() => openSignIn({ ask: "ghost_check" })}');
  });

  it("the 90-day filter asks a guest to sign in instead of filtering", () => {
    expect(feed).toContain('onClick={() => (guest ? openSignIn({ ask: "ghost_check" }) : setHideLongOpen(true))}');
    expect(feed).toContain("setGuest(!session);");
  });
});
