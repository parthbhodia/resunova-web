/**
 * The /jobs/ page summary: counts by list, city, field and company, a daily
 * series and a few real postings. The pipeline computes it once a day and the
 * API serves the stored row (`GET /api/seo/jobs-hub`); nothing here counts jobs.
 *
 * Server only, read anonymously like `lib/publicJobs.ts`. The summary decorates
 * the page; the job list under it is the page. So unlike a job page, an
 * unreachable or missing summary is `null` and the page renders the list alone.
 */

export const HUB_REVALIDATE_SECONDS = 3600;

/** The headline figure: a fixed marketing number, the same one the blog uses
 *  (founder, 2026-12-05: "Change to 1M+ ... just add it for growth"). The
 *  live counts stay in the sections below, each with its window and date. */
export const JOBS_HEADLINE_COUNT = "1M+";
const HUB_TIMEOUT_MS = 4000;

export type HubJob = {
  id: string;
  title: string;
  company: string;
  companyDomain: string;
  location: string;
  workModel: string | null;
  payTopUsd: number | null;
  postedAt: string | null;
};

export type HubMetro = { slug: string; label: string; count: number; week: number; daily: number[] };

export type JobsHub = {
  generatedAt: string;
  windowDays: number;
  totals: { open: number; week: number; remote: number; h1b: number; entry: number; pay150k: number };
  daily: { date: string; count: number }[];
  fields: { family: string; count: number }[];
  metros: HubMetro[];
  companies: { name: string; domain: string; count: number }[];
  realOpenings: { checked: number; noReposts: number } | null;
  featured: HubJob[];
  latest: HubJob[];
};

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const count = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.round(v) : null;
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

function job(v: unknown): HubJob | null {
  if (!isObj(v)) return null;
  const id = str(v.id);
  const title = str(v.title);
  if (!id || !title) return null;
  return {
    id,
    title,
    company: str(v.company),
    companyDomain: str(v.companyDomain),
    location: str(v.location),
    workModel: str(v.workModel) || null,
    payTopUsd: count(v.payTopUsd),
    postedAt: str(v.postedAt) || null,
  };
}

/** The API's answer, or null when it is not one this page can draw. */
export function parseJobsHub(raw: unknown): JobsHub | null {
  if (!isObj(raw) || raw.version !== 1 || !isObj(raw.totals)) return null;
  const generatedAt = str(raw.generatedAt);
  if (!generatedAt || Number.isNaN(Date.parse(generatedAt))) return null;
  const t = raw.totals;
  const totals = {
    open: count(t.open), week: count(t.week), remote: count(t.remote),
    h1b: count(t.h1b), entry: count(t.entry), pay150k: count(t.pay150k),
  };
  if (Object.values(totals).some((n) => n === null) || totals.open === 0) return null;
  const real = isObj(raw.realOpenings) ? raw.realOpenings : null;
  const checked = real ? count(real.checked) : null;
  const noReposts = real ? count(real.noReposts) : null;
  return {
    generatedAt,
    windowDays: count(raw.windowDays) ?? 30,
    totals: totals as JobsHub["totals"],
    daily: arr(raw.daily).flatMap((d) =>
      isObj(d) && str(d.date) && count(d.count) !== null ? [{ date: str(d.date), count: count(d.count)! }] : []),
    fields: arr(raw.fields).flatMap((f) =>
      isObj(f) && str(f.family) && count(f.count) ? [{ family: str(f.family), count: count(f.count)! }] : []),
    metros: arr(raw.metros).flatMap((m) =>
      isObj(m) && str(m.slug) && str(m.label) && count(m.count)
        ? [{ slug: str(m.slug), label: str(m.label), count: count(m.count)!, week: count(m.week) ?? 0,
            daily: arr(m.daily).map((n) => count(n) ?? 0) }]
        : []),
    companies: arr(raw.companies).flatMap((c) =>
      isObj(c) && str(c.name) && count(c.count) ? [{ name: str(c.name), domain: str(c.domain), count: count(c.count)! }] : []),
    realOpenings: checked && noReposts !== null && noReposts <= checked ? { checked, noReposts } : null,
    featured: arr(raw.featured).flatMap((j) => job(j) ?? []),
    latest: arr(raw.latest).flatMap((j) => job(j) ?? []),
  };
}

/** The stored summary, or null when there is none or the API cannot be reached. */
export async function fetchJobsHub(): Promise<JobsHub | null> {
  const base = (process.env.NEXT_PUBLIC_API_URL ?? "").trim().replace(/\/+$/, "") || "http://localhost:8765";
  try {
    const res = await fetch(`${base}/api/seo/jobs-hub`, {
      headers: { accept: "application/json" },
      next: { revalidate: HUB_REVALIDATE_SECONDS },
      signal: AbortSignal.timeout(HUB_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    return parseJobsHub(await res.json());
  } catch {
    return null;
  }
}

// ── Words and numbers ──────────────────────────────────────────────────────

const FIELD_LABELS: Record<string, string> = {
  software: "Software", data: "Data", product: "Product", design: "Design",
  healthcare: "Healthcare", sales: "Sales", marketing: "Marketing", finance: "Finance",
  operations: "Operations", legal: "Legal", recruiting: "Recruiting", education: "Education",
  skilled_trades: "Skilled trades", customer_success: "Customer success", psychology: "Psychology",
  retail: "Retail", food_service: "Food service", driving: "Driving",
};

export function fieldLabel(family: string): string {
  return FIELD_LABELS[family] ?? family.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
}

export const fmt = (n: number): string => n.toLocaleString("en-US");

/** "$185k" for a yearly figure. */
export function payLabel(usd: number): string {
  return usd >= 1000 ? `$${Math.round(usd / 1000)}k` : `$${usd}`;
}

export function dayLabel(iso: string, style: "short" | "long" = "short"): string {
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
  return d.toLocaleDateString("en-US", style === "long"
    ? { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }
    : { month: "short", day: "numeric", timeZone: "UTC" });
}

export function percent(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}

/** Points of a line chart in a `w` × `h` box, as an SVG path. */
export function linePath(values: number[], w: number, h: number, pad = 6): string {
  if (values.length === 0) return "";
  const max = Math.max(...values, 1);
  const step = values.length > 1 ? (w - 2 * pad) / (values.length - 1) : 0;
  return values
    .map((v, i) => `${i ? "L" : "M"}${(pad + i * step).toFixed(1)} ${(h - pad - (v / max) * (h - 2 * pad)).toFixed(1)}`)
    .join(" ");
}

/** Feed links for the parts of the summary that have a matching filter. */
export const feedHref = {
  company: (name: string) => `/?view=jobs&company=${encodeURIComponent(name)}`,
  search: "/",
};
