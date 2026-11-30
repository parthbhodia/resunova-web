/**
 * What the job feed read out of a typed search.
 *
 * The API turns "software engineer over 200k remote in austin" into a pay floor,
 * a work model and a place, and searches on "software engineer". It does that on
 * its own, so without this the results are filtered and nothing says why. The
 * reading comes from the API (`GET /api/jobs/parse-query`), which uses the same
 * rules as the feed; nothing is parsed here.
 */
import { apiFetch } from "@/lib/apiClient";

export type QueryFilters = {
  salaryMin?: number;
  workModels?: string[];
  employmentType?: string;
  location?: string;
  sponsor?: boolean;
  clearance?: string;
  maxAgeDays?: number;
  experience?: string;
};

export type QueryReading = {
  /** The words left to search on, once the filters are taken out. */
  text: string;
  /** One short label per filter that was read, in a fixed order. */
  labels: string[];
  /** A pay floor hides every posting that states no pay. */
  hidesUnpaid: boolean;
};

const WORK_MODEL: Record<string, string> = { remote: "Remote", hybrid: "Hybrid", onsite: "On-site" };
const EMPLOYMENT: Record<string, string> = {
  internship: "Internship",
  contract: "Contract",
  full_time: "Full-time",
};

function money(amount: number): string {
  if (amount >= 1_000_000) return `$${+(amount / 1_000_000).toFixed(2)}M+`;
  if (amount >= 1_000) return `$${+(amount / 1_000).toFixed(1)}k+`;
  return `$${amount}+`;
}

/** "austin, TX" -> "Austin, TX"; "new york" -> "New York". */
function place(raw: string): string {
  const [city, state] = raw.split(",").map((part) => part.trim());
  const titled = city.replace(/\b[a-z]/g, (c) => c.toUpperCase());
  return state ? `${titled}, ${state.toUpperCase()}` : titled;
}

/** The labels to show for what the API read. Unknown values are left out, never guessed. */
export function describeFilters(filters: QueryFilters | null | undefined): string[] {
  const f = filters ?? {};
  const out: string[] = [];
  if (typeof f.salaryMin === "number" && f.salaryMin > 0) out.push(`${money(f.salaryMin)} pay`);
  for (const model of Array.isArray(f.workModels) ? f.workModels : []) {
    if (WORK_MODEL[model]) out.push(WORK_MODEL[model]);
  }
  if (f.employmentType && EMPLOYMENT[f.employmentType]) out.push(EMPLOYMENT[f.employmentType]);
  if (f.experience === "entry") out.push("Entry level");
  if (typeof f.location === "string" && f.location.trim()) out.push(`In ${place(f.location)}`);
  if (f.sponsor === true) out.push("H-1B sponsors");
  if (f.clearance === "required") out.push("Clearance required");
  if (f.clearance === "exclude") out.push("No clearance needed");
  if (typeof f.maxAgeDays === "number" && f.maxAgeDays > 0) {
    out.push(f.maxAgeDays === 1 ? "Posted today" : `Posted in the last ${f.maxAgeDays} days`);
  }
  return out;
}

/**
 * Ask the API how it reads a typed search. Null when it read no filter, when
 * the endpoint is missing (an older API) or on any failure: showing nothing is
 * right in all three, and the search itself is unaffected.
 */
export async function fetchQueryReading(typed: string): Promise<QueryReading | null> {
  const q = typed.trim();
  if (q.length < 3) return null;
  try {
    const resp = await apiFetch(`/api/jobs/parse-query?q=${encodeURIComponent(q)}`);
    if (!resp.ok) return null;
    const data = await resp.json();
    const labels = describeFilters(data?.filters);
    if (labels.length === 0) return null;
    return {
      text: typeof data?.text === "string" ? data.text : "",
      labels,
      hidesUnpaid: typeof data?.filters?.salaryMin === "number" && data.filters.salaryMin > 0,
    };
  } catch {
    return null;
  }
}
