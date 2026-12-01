/**
 * Public job postings, read live from the API on the server.
 *
 * WHY THIS REPLACED A SNAPSHOT. The public `/jobs/<id>/` pages used to be
 * generated at build time from a committed list of the newest ~1000 postings,
 * on a host that could not render anything on demand. Every deploy replaced
 * most of that list, so a URL Google had indexed last week stopped existing
 * and the visitor got a 404 for a role that was usually still open. On Vercel a
 * page can be rendered when it is asked for, so the page now asks the API about
 * the id in the address. A posting that is open renders; one that is not is a
 * real 404; there is no list to fall out of.
 *
 * Server only. It reads the API anonymously: this is public data, the server
 * has no visitor session to attach, and `lib/apiClient.ts` is a browser module
 * (it reads the Supabase session). That is why this file calls `fetch`
 * directly, and why `lib/__tests__/apiClientUsage.test.ts` does not apply.
 *
 * THE RULE THAT MATTERS: "the API says it is gone" and "the API could not be
 * reached" are different answers and must never look alike. The first returns
 * null (the page 404s). The second throws, so the page errors, is not cached,
 * and the last good copy keeps serving. Turning an outage into a 404 would
 * retire every indexed job page for as long as the API was down, which is the
 * failure this module exists to remove.
 */

import { cache } from "react";
import { isPostingId } from "@/lib/staleJobLink";

export type PublicJob = {
  id: string;
  title: string;
  company: string;
  companySlug: string;
  companyDomain: string;
  url: string;
  location: string;
  postedAt: string | null;
  description: string;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  salaryPeriod: string | null;
  workModel: string | null;
  employmentType: string | null;
  industry: string | null;
  /** ISO-2 code for a posting outside the US; null for US or unknown. */
  country?: string | null;
  /** "entry" | "mid" | "senior" | … as the API classified it; null when unknown. */
  seniority?: string | null;
  /** "listing" when the ATS stated the pay, "jd" when it was read from the text. */
  salarySource?: string | null;
  /** Requirements extracted from the posting; 0 when none were. */
  totalRequirements?: number;
};

/** The API could not be reached or answered something this module does not understand. */
export class PublicJobsUnavailableError extends Error {
  constructor(message: string) {
    super(`Public jobs unavailable: ${message}`);
    this.name = "PublicJobsUnavailableError";
  }
}

/**
 * A posting page is rebuilt at most this often: once a day.
 *
 * Crawlers walk the ~20,000 job URLs in the sitemap around the clock, and each
 * rebuild is a Vercel function call plus API requests. A posting rarely
 * changes within a day. The cost: a posting that closes can stay up for up to
 * a day before its page turns into a 404.
 */
export const JOB_REVALIDATE_SECONDS = 86400;
/** The listing and the sitemap move faster than any one posting. */
export const INDEX_REVALIDATE_SECONDS = 900;
/** Give up on a hung API well inside the platform's function limit. */
export const FETCH_TIMEOUT_MS = 8000;

/**
 * The widest window and cap `GET /api/seo/jobs` will serve: its own
 * `_int_param` clamps `max_age_days` to 90 and `max_postings` to 5000
 * (resunova-api `resume_gui/routes/seo.py`), deliberately, so the sitemap and
 * listing stay "a useful, fresh subset rather than hundreds of thousands of
 * thin or expired documents." This used to ask for 30/1000 — the same window
 * a retired build-time snapshot generator used — which left the sitemap
 * surfacing a small fraction of what the API would actually serve once job
 * pages started rendering on demand for any id (see `fetchPublicJob`). Asking
 * for the API's real ceiling is the most this endpoint will ever discover;
 * raising discovery further means raising the API's own cap, a deliberate
 * product choice made there, not here.
 */
const INDEX_QUERY = "max_age_days=90&max_postings=5000";

export function jobHref(id: string): string {
  return `/jobs/${encodeURIComponent(id)}`;
}

function apiBase(): string {
  const configured = (process.env.NEXT_PUBLIC_API_URL ?? "").trim();
  if (configured) return configured.replace(/\/+$/, "");
  // A server that falls back to localhost fails every request with a
  // connection error that names nothing useful, so say what is missing.
  if (process.env.NODE_ENV === "production") {
    throw new PublicJobsUnavailableError("NEXT_PUBLIC_API_URL is not set for this deployment");
  }
  return "http://localhost:8765";
}

async function getFromApi(path: string, revalidate: number, timeoutMs = FETCH_TIMEOUT_MS): Promise<Response> {
  const url = `${apiBase()}${path}`;
  try {
    return await fetch(url, {
      headers: { accept: "application/json" },
      next: { revalidate },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new PublicJobsUnavailableError(`${path}: ${reason}`);
  }
}

async function readJson(res: Response, path: string): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    throw new PublicJobsUnavailableError(`${path}: response was not JSON`);
  }
}

const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const strOrNull = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const numOrNull = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** `GET /api/jobs/{id}` → the fields the public page renders. */
function fromDetail(raw: Record<string, unknown>, requestedId: string): PublicJob {
  return {
    id: str(raw.id) || requestedId,
    title: str(raw.title),
    company: str(raw.company),
    companySlug: str(raw.companySlug),
    companyDomain: str(raw.companyDomain),
    url: str(raw.url),
    location: str(raw.location),
    postedAt: strOrNull(raw.postedAt),
    description: str(raw.jdText),
    salaryMin: numOrNull(raw.salaryMin),
    salaryMax: numOrNull(raw.salaryMax),
    salaryCurrency: strOrNull(raw.salaryCurrency),
    salaryPeriod: strOrNull(raw.salaryPeriod),
    workModel: strOrNull(raw.workModel),
    employmentType: strOrNull(raw.employmentType),
    industry: strOrNull(raw.industry),
    country: strOrNull(raw.country),
    seniority: strOrNull(raw.seniority),
    salarySource: strOrNull(raw.salarySource),
    totalRequirements: numOrNull(raw.totalRequirements) ?? 0,
  };
}

/**
 * The posting for `id` if it is open, null if it is closed or does not exist.
 * Throws `PublicJobsUnavailableError` when that cannot be determined.
 */
export const fetchPublicJob = cache(async (id: string): Promise<PublicJob | null> => {
  if (!isPostingId(id)) return null;
  const path = `/api/jobs/${encodeURIComponent(id)}`;
  const res = await getFromApi(path, JOB_REVALIDATE_SECONDS);

  // The API answers 404 for an id it does not hold and 400 for a malformed one.
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new PublicJobsUnavailableError(`${path}: HTTP ${res.status}`);

  const body = await readJson(res, path);
  if (!body || typeof body !== "object") throw new PublicJobsUnavailableError(`${path}: empty body`);
  const raw = body as Record<string, unknown>;

  // A missing flag is the API's contract changing under us, not a closed job.
  // Reading it as closed would 404 every posting at once.
  if (typeof raw.isActive !== "boolean") {
    throw new PublicJobsUnavailableError(`${path}: response has no isActive flag`);
  }
  if (!raw.isActive) return null;
  return fromDetail(raw, id);
});

/**
 * Whether a posting is worth putting in a search index. Mirrors the API's own
 * `_indexable_job` plus its US-only scope: a page without a title, description,
 * apply link, date or a real location is thin, and "12 locations" is not a place.
 */
export function isIndexablePosting(job: PublicJob): boolean {
  const location = job.location.trim();
  return Boolean(
    job.id &&
      job.title &&
      job.company &&
      job.description &&
      job.url &&
      job.postedAt &&
      location &&
      !/^\d+\s+locations?$/i.test(location) &&
      !job.country,
  );
}

function fromIndexRow(raw: unknown): PublicJob | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = str(r.id);
  if (!isPostingId(id)) return null;
  return {
    id,
    title: str(r.title),
    company: str(r.company),
    companySlug: str(r.companySlug),
    companyDomain: str(r.companyDomain),
    url: str(r.url),
    location: str(r.location),
    postedAt: strOrNull(r.postedAt),
    description: str(r.description),
    salaryMin: numOrNull(r.salaryMin),
    salaryMax: numOrNull(r.salaryMax),
    salaryCurrency: strOrNull(r.salaryCurrency),
    salaryPeriod: strOrNull(r.salaryPeriod),
    workModel: strOrNull(r.workModel),
    employmentType: strOrNull(r.employmentType),
    industry: strOrNull(r.industry),
    country: null,
  };
}

export type PublicJobIndex = { jobs: PublicJob[]; generatedAt: string | null };

/**
 * The freshest public postings, now only a fallback for the `/jobs/` listing
 * and the sitemap when their own light endpoints answer 404.
 * Throws when the API cannot be reached: an empty list caused by an outage
 * must not be cached as if the board were empty.
 *
 * ⚠️ ABOUT 5 MB, descriptions included. That is over Next's 2 MB data-cache
 * limit, so every call downloads it again. Never call it from a page that is
 * rendered per posting: the job page did, and crawlers turned that into most of
 * a $41 week of Railway egress.
 */
export const fetchPublicJobIndex = cache(async (): Promise<PublicJobIndex> => {
  const path = `/api/seo/jobs?${INDEX_QUERY}`;
  const res = await getFromApi(path, INDEX_REVALIDATE_SECONDS);
  if (!res.ok) throw new PublicJobsUnavailableError(`${path}: HTTP ${res.status}`);

  const body = await readJson(res, path);
  const rows = body && typeof body === "object" ? (body as Record<string, unknown>).jobs : undefined;
  if (!Array.isArray(rows)) throw new PublicJobsUnavailableError(`${path}: response has no jobs array`);

  const jobs = rows.map(fromIndexRow).filter((j): j is PublicJob => j !== null && isIndexablePosting(j));
  const generatedAt = strOrNull((body as Record<string, unknown>).generatedAt);
  return { jobs, generatedAt };
});

export type SitemapJobs = { jobs: { id: string; postedAt: string | null }[]; generatedAt: string | null };

/**
 * The API reads this list from the database 1,000 rows at a time: 10.7 s for
 * 20,000 when timed from a developer machine. Only the sitemap waits for it.
 */
export const SITEMAP_TIMEOUT_MS = 30_000;

/**
 * Postings for the sitemap. Separate from the index above because that one
 * carries full descriptions, which keeps it to about 1,000 postings.
 */
export async function fetchSitemapJobs(): Promise<SitemapJobs> {
  const path = "/api/seo/job-urls?max_age_days=90&max_urls=20000";
  const res = await getFromApi(path, INDEX_REVALIDATE_SECONDS, SITEMAP_TIMEOUT_MS);
  // An API that has not deployed this route yet. Any other failure throws.
  if (res.status === 404) return fetchPublicJobIndex();
  if (!res.ok) throw new PublicJobsUnavailableError(`${path}: HTTP ${res.status}`);

  const body = await readJson(res, path);
  const rows = body && typeof body === "object" ? (body as Record<string, unknown>).jobs : undefined;
  if (!Array.isArray(rows)) throw new PublicJobsUnavailableError(`${path}: response has no jobs array`);

  const jobs = rows.flatMap((row) => {
    const r = (row ?? {}) as Record<string, unknown>;
    const id = str(r.id);
    return isPostingId(id) ? [{ id, postedAt: strOrNull(r.postedAt) }] : [];
  });
  return { jobs, generatedAt: strOrNull((body as Record<string, unknown>).generatedAt) };
}


/** What one row of the "Similar roles" card needs. */
export type SimilarJob = Pick<
  PublicJob,
  "id" | "title" | "company" | "companySlug" | "companyDomain" | "location" | "workModel" | "employmentType"
>;

/** The card is a side panel: it may not hold the page as long as the posting itself may. */
export const SIMILAR_TIMEOUT_MS = 2500;

/**
 * A side card's rows: a short list of postings in the lean shape both
 * `/similar` and `/more-at-company` answer with.
 *
 * Unlike the rest of this module it NEVER THROWS: a side card must not fail the
 * page, so null here means "show no card", whatever went wrong.
 */
async function fetchSideCardRows(path: string): Promise<SimilarJob[] | null> {
  try {
    const res = await getFromApi(path, JOB_REVALIDATE_SECONDS, SIMILAR_TIMEOUT_MS);
    if (!res.ok) return null;
    const body = (await readJson(res, path)) as { jobs?: unknown };
    if (!Array.isArray(body?.jobs)) return null;
    return body.jobs
      .map((raw): SimilarJob => {
        const row = (raw ?? {}) as Record<string, unknown>;
        return {
          id: str(row.id),
          title: str(row.title),
          company: str(row.company),
          companySlug: str(row.companySlug),
          companyDomain: str(row.companyDomain),
          location: str(row.location),
          workModel: strOrNull(row.workModel),
          employmentType: strOrNull(row.employmentType),
        };
      })
      .filter((row) => isPostingId(row.id) && row.title !== "" && row.company !== "");
  } catch {
    return null;
  }
}

/**
 * `GET /api/seo/jobs/{id}/similar`: other employers' postings nearest to this one
 * by their stored embeddings, closest first. Never throws.
 */
export async function fetchSimilarJobs(id: string): Promise<SimilarJob[] | null> {
  if (!isPostingId(id)) return null;
  return fetchSideCardRows(`/api/seo/jobs/${encodeURIComponent(id)}/similar`);
}

/**
 * `GET /api/seo/jobs/{id}/more-at-company`: up to five other open roles at this
 * posting's employer, newest first, a few hundred bytes each. Never throws; an
 * API that has not deployed the route answers 404, which means no card.
 */
export async function fetchMoreAtCompany(id: string): Promise<SimilarJob[] | null> {
  if (!isPostingId(id)) return null;
  return fetchSideCardRows(`/api/seo/jobs/${encodeURIComponent(id)}/more-at-company`);
}

/** How many postings one /jobs/ page asks for. */
export const JOBS_PER_PAGE = 50;

export type ListedJob = Pick<PublicJob, "id" | "title" | "company" | "location" | "workModel">;
export type JobListPage = { jobs: ListedJob[]; hasMore: boolean; generatedAt: string | null };

/**
 * One page of the public /jobs/ list.
 *
 * The rows carry no description, so the API decides which postings belong:
 * `isIndexablePosting` would reject every one of them here.
 */
export async function fetchJobListPage(page: number): Promise<JobListPage> {
  const path = `/api/seo/jobs-page?max_age_days=90&per_page=${JOBS_PER_PAGE}&page=${page}`;
  const res = await getFromApi(path, INDEX_REVALIDATE_SECONDS);
  // An API that has not deployed this route yet. Any other failure throws.
  if (res.status === 404) {
    const index = await fetchPublicJobIndex();
    const start = (page - 1) * JOBS_PER_PAGE;
    return {
      jobs: index.jobs.slice(start, start + JOBS_PER_PAGE),
      hasMore: index.jobs.length > start + JOBS_PER_PAGE,
      generatedAt: index.generatedAt,
    };
  }
  if (!res.ok) throw new PublicJobsUnavailableError(`${path}: HTTP ${res.status}`);

  const body = await readJson(res, path);
  const raw = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  if (!Array.isArray(raw.jobs)) throw new PublicJobsUnavailableError(`${path}: response has no jobs array`);

  const jobs = raw.jobs.flatMap((row) => {
    const r = (row ?? {}) as Record<string, unknown>;
    const job = {
      id: str(r.id),
      title: str(r.title),
      company: str(r.company),
      location: str(r.location),
      workModel: strOrNull(r.workModel),
    };
    return isPostingId(job.id) && job.title && job.company ? [job] : [];
  });
  return { jobs, hasMore: raw.hasMore === true, generatedAt: strOrNull(raw.generatedAt) };
}
