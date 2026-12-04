/**
 * What a Library card says about each saved résumé.
 *
 * Before this, every analyzed card was titled by the résumé's raw header line
 * ("Name | +1 555 … | name@…", because `resume_analyses.label` is the header)
 * with the fixed subtitle "Resume analysis", and never showed its top issues:
 * the list query does not load the `result` blob, but the card read issues
 * from it. Two scans of one file were indistinguishable, and a scan of a
 * different person's résumé did not look like a scan at all. Tailored cards
 * were titled by `company`, which is the placeholder "—" whenever the run had
 * no company, so the job they were tailored for was hidden in the subtitle.
 *
 * Pure: no Supabase, no React. Pinned in libraryCardText.test.ts.
 */

/** Uploads are stored as `analyze-<uuid>.pdf` when the browser gave no name. */
const SYNTHETIC_FILENAME = /^analyze-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z0-9]+$/i;

/** A filename worth showing: present and not the API's generated one. */
export function displayFilename(name: string | null | undefined): string | null {
  const n = (name ?? "").trim();
  if (!n || SYNTHETIC_FILENAME.test(n)) return null;
  return n;
}

/** True for a placeholder company/role ("", "—", "-"). */
function isPlaceholder(value: string | null | undefined): boolean {
  const v = (value ?? "").trim();
  return !v || /^[—–-]+$/.test(v);
}

/**
 * The person's name from a résumé header label ("Name | phone | email").
 * Contact details stay off the card title; the full label is the fallback
 * when the first segment is empty.
 */
export function analysisTitle(label: string | null | undefined): string {
  const raw = (label ?? "").trim();
  if (!raw) return "Analyzed résumé";
  const first = raw.split("|")[0]?.trim();
  return first || raw;
}

/** Subtitle for an analyzed card: the file it came from, when we know it. */
export function analysisSubtitle(sourceFilename: string | null | undefined): string {
  return displayFilename(sourceFilename) ?? "Resume analysis";
}

/** Title + subtitle for a tailored (Tailor match / generated) card. */
export function tailoredCardText(company: string | null | undefined, role: string | null | undefined): {
  title: string;
  subtitle: string;
} {
  const hasCompany = !isPlaceholder(company);
  const hasRole = !isPlaceholder(role);
  if (hasCompany) {
    return { title: company!.trim(), subtitle: hasRole ? role!.trim() : "Generated for a job" };
  }
  if (hasRole) return { title: role!.trim(), subtitle: "Tailored résumé" };
  return { title: "Tailored résumé", subtitle: "Generated for a job" };
}

/** One readable line from a `topIssues` entry (string or issue object). */
export function issueLabel(raw: unknown): string {
  if (typeof raw === "string") return raw.trim();
  if (!raw || typeof raw !== "object") return "";
  const obj = raw as Record<string, unknown>;
  for (const key of ["issue", "title", "description", "whyItMatters", "suggestion"]) {
    const value = obj[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

/** Up to `limit` issue lines from a `topIssues` value of unknown shape. */
export function topIssueLabels(topIssues: unknown, limit = 3): string[] {
  if (!Array.isArray(topIssues)) return [];
  return topIssues.map(issueLabel).filter(Boolean).slice(0, limit);
}
