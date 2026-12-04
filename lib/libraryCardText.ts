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

/**
 * A short name for a job from its pasted description: the first line, or the
 * host of a pasted posting URL. Used only when the run saved no company or
 * role, so a card never reads "Tailored résumé / Generated for a job" while
 * the job's own text is stored on the row.
 */
export function jobDescriptionLabel(jobDescription: string | null | undefined, max = 60): string {
  const first = (jobDescription ?? "").split(/\r?\n/).map(l => l.trim()).find(Boolean) ?? "";
  if (!first) return "";
  if (/^https?:\/\//i.test(first)) {
    try {
      return new URL(first).hostname.replace(/^www\./, "");
    } catch {
      /* fall through to the text */
    }
  }
  return first.length > max ? `${first.slice(0, max - 1).trimEnd()}…` : first;
}

/** Title + subtitle for a tailored (Tailor match / generated) card. */
export function tailoredCardText(
  company: string | null | undefined,
  role: string | null | undefined,
  jobDescription?: string | null,
): {
  title: string;
  subtitle: string;
} {
  const hasCompany = !isPlaceholder(company);
  const hasRole = !isPlaceholder(role);
  if (hasCompany) {
    return { title: company!.trim(), subtitle: hasRole ? role!.trim() : "Generated for a job" };
  }
  if (hasRole) return { title: role!.trim(), subtitle: "Tailored résumé" };
  const fromJd = jobDescriptionLabel(jobDescription);
  if (fromJd) return { title: fromJd, subtitle: "Tailored résumé" };
  return { title: "Tailored résumé", subtitle: "Generated for a job" };
}

/**
 * What tells one run's résumé apart from another's in "Scans of this job":
 * the résumé's headline, else its first line after the name. Every run starts
 * with the same name, so the name alone labels nothing.
 */
export function resumeRunLabel(resumeDoc: Record<string, unknown> | null | undefined): string {
  const doc = resumeDoc ?? {};
  const structured = doc.structured && typeof doc.structured === "object"
    ? doc.structured as Record<string, unknown>
    : null;
  const headline = typeof structured?.headline === "string" ? structured.headline.trim() : "";
  if (headline) return headline;
  const lines = previewLines(typeof doc.profile === "string" ? doc.profile : "", 4);
  // Skip the name line and contact lines (an @, a phone number or a URL).
  const descriptive = lines.slice(1).find(l => !/@|\+?\d[\d\s().-]{6,}|https?:|linkedin\.com/i.test(l));
  return descriptive ?? "";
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

/* ── Tailored runs of one job ───────────────────────────────────────────── */

/**
 * One job, one card. A Tailor match is saved per folder, and the folder is
 * built from company + role, so scanning one posting before and after filling
 * the company field (or with a different résumé) left near-identical cards
 * side by side. Runs that share a job description are grouped; the newest is
 * the card, and the detail panel lists every run so none is hidden.
 */
export function jdGroupKey(jobDescription: string | null | undefined): string | null {
  const s = (jobDescription ?? "").replace(/\s+/g, " ").trim().toLowerCase();
  return s ? s : null;
}

export function groupTailoredRuns<T extends { job_description?: string | null; created_at: string }>(
  records: T[],
): { latest: T; runs: T[] }[] {
  const groups = new Map<string, T[]>();
  const out: { latest: T; runs: T[] }[] = [];
  const sorted = [...records].sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""));
  for (const r of sorted) {
    const key = jdGroupKey(r.job_description);
    if (!key) {
      out.push({ latest: r, runs: [r] });
      continue;
    }
    const g = groups.get(key);
    if (g) g.push(r);
    else {
      const runs = [r];
      groups.set(key, runs);
      out.push({ latest: r, runs });
    }
  }
  return out;
}

/** "Role · Company" (or whichever is real) for the detail panel's Job row. */
export function jobHeadline(
  company: string | null | undefined,
  role: string | null | undefined,
  jobDescription?: string | null,
): string {
  const c = isPlaceholder(company) ? "" : company!.trim();
  const r = isPlaceholder(role) ? "" : role!.trim();
  if (c && r) return `${r} · ${c}`;
  return r || c || jobDescriptionLabel(jobDescription) || "—";
}

/** Non-empty lines of a stored résumé text, for a paper-style preview. */
export function previewLines(text: string | null | undefined, limit = 60): string[] {
  return (text ?? "")
    .split(/\n+/)
    .map(line => line.trim())
    .filter(Boolean)
    .slice(0, limit);
}
