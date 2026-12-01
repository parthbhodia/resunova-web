/**
 * Ghost-job signals as the API sends them (resunova-api
 * `resume_gui/jobs/ghost_signals.py`), and the words the cards show.
 *
 * The label counts kinds of evidence (long open, a talent-pool title, two or
 * more earlier postings): one kind is "Likely", two are "Most likely". No label
 * says nothing about whether the job is real, so the UI never shows a "fresh"
 * or "real" badge in its place.
 */

export type GhostKind = "long_open" | "talent_pool" | "reposted";

export type GhostSignals = {
  level: "likely" | "most_likely" | null;
  kinds: GhostKind[];
  reasons: string[];
  /** Earliest of when we first saw this listing and the board's posting date. */
  openSince: string | null;
  openDays: number | null;
  /** The board's posting date, when it moved 30+ days after we first saw the listing. */
  dateRefreshedAt: string | null;
  /** Earlier postings of the same job (copies open at the same time count once). */
  reposts: number;
  repostedSince: string | null;
};

export const GHOST_LABEL: Record<"likely" | "most_likely", string> = {
  likely: "Likely a ghost job",
  most_likely: "Most likely a ghost job",
};

/** Below this, "open N months" is not worth a line on the card. */
export const OPEN_FACT_MIN_DAYS = 60;

function shortDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

/** Facts in plain words, most telling first. Every one is true of the data. */
export function ghostFacts(g: GhostSignals | null | undefined): string[] {
  if (!g) return [];
  const out: string[] = [];
  if (g.openDays != null && g.openDays >= OPEN_FACT_MIN_DAYS) {
    // A lower bound: our records start when we first saw the listing.
    out.push(`Open ${Math.floor(g.openDays / 30)}+ months`);
  }
  if (g.reposts > 0) {
    const since = shortDate(g.repostedSince);
    const times = g.reposts === 1 ? "once" : `${g.reposts} times`;
    out.push(`Reposted ${times}${since ? ` since ${since}` : ""}`);
  }
  const refreshed = shortDate(g.dateRefreshedAt);
  if (refreshed) out.push(`Date refreshed ${refreshed}`);
  if (g.kinds.includes("talent_pool")) out.push("Talent pool, not a specific opening");
  return out;
}

export function ghostLabel(g: GhostSignals | null | undefined): string | null {
  return g?.level ? GHOST_LABEL[g.level] : null;
}

/** Chip colours: a tint with its own ink, so the text passes contrast in both themes. */
export function ghostTone(level: GhostSignals["level"]): { bg: string; ink: string } | null {
  if (level === "most_likely") return { bg: "var(--red-bg)", ink: "var(--red-ink)" };
  if (level === "likely") return { bg: "var(--amber-bg)", ink: "var(--amber-ink)" };
  return null;
}
