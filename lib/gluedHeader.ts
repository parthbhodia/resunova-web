/**
 * A job header line that was saved as one glued string.
 *
 * Field case 2026-12-05: a saved Tailor run stored the UMBC job's title as
 * "Senior Fullstack Developer· University of Maryland, Baltimore CountyJan 2022 - Dec 2022".
 * The old preview editor read a header back with `textContent`, which runs the
 * title, the dot, the company and the dates together with no separator. A
 * line with no "|" was then taken whole as the title, and Tailor keeps edits
 * between visits, so every load and every save carried it forward.
 *
 * The title is recovered as the text before the company name, which the entry
 * still holds separately. Nothing is guessed: without the company in the line,
 * the text is left as it is.
 */

const TRAILING = /[\s··|,–—-]+$/;

/** The title inside a glued line, or null when the line is not one. */
export function titleFromGluedLine(line: string, company: string | undefined): string | null {
  const text = (line ?? "").trim();
  const co = (company ?? "").trim();
  if (!text || !co || co.length < 3 || text.includes("|")) return null;
  const at = text.toLowerCase().indexOf(co.toLowerCase());
  if (at <= 0) return null;
  const title = text.slice(0, at).replace(TRAILING, "").trim();
  return title || null;
}

/** An entry whose title has its own company (and dates) glued onto it, repaired. */
export function repairGluedRole<T extends { role?: string; company?: string }>(entry: T): T {
  const role = (entry?.role ?? "").trim();
  const title = titleFromGluedLine(role, entry?.company);
  if (!title || title === role) return entry;
  return { ...entry, role: title };
}
