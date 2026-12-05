import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { SITE_URL } from "@/lib/brand";
import JobsHubSections from "@/components/jobs/hub/JobsHubSections";
import { fetchJobsHub } from "@/lib/jobsHub";
import { fetchJobListPage, jobHref } from "@/lib/publicJobs";

// Rendered per request so a build never depends on the API. Each page of the
// API response is cached for 15 minutes (INDEX_REVALIDATE_SECONDS), so this
// does not query the database per visitor.
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ page?: string | string[] }> };

/**
 * The page asked for. Anything that is not a whole number from 2 up, `?page=1`
 * included, redirects to /jobs/ so the first page has one address.
 */
async function requestedPage(searchParams: Props["searchParams"]): Promise<number> {
  const raw = (await searchParams).page;
  if (raw === undefined) return 1;
  if (typeof raw === "string" && /^[1-9]\d{0,5}$/.test(raw) && raw !== "1") return Number(raw);
  permanentRedirect("/jobs/");
}

const pageHref = (page: number) => (page === 1 ? "/jobs/" : `/jobs/?page=${page}`);

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const page = await requestedPage(searchParams);
  return {
    title: `Fresh Jobs from Company Career Sites${page > 1 ? `, Page ${page}` : ""} | Resunova`,
    description: "Browse fresh job openings sourced from company career sites. Read each full job description and apply directly, without a subscription or paywall.",
    alternates: { canonical: `${SITE_URL}${pageHref(page)}` },
    robots: { index: true, follow: true },
  };
}

// 44px outright: the root font size is 14px, so `min-h-11` is only 38.5px.
const PAGE_LINK = "inline-flex min-h-[44px] items-center rounded-lg border border-border bg-surface px-4 text-text no-underline hover:text-accent";

export default async function JobsIndexPage({ searchParams }: Props) {
  const page = await requestedPage(searchParams);
  // Throws when the API cannot be reached, rather than drawing an empty board
  // that reads as "there are no jobs".
  // The summary sections sit above page 1 only. A missing or unreachable
  // summary is null and the page is the list alone, as before.
  const [{ jobs, hasMore, generatedAt }, hub] = await Promise.all([
    fetchJobListPage(page),
    page === 1 ? fetchJobsHub() : Promise.resolve(null),
  ]);
  // Past the end is not a page worth indexing.
  if (page > 1 && jobs.length === 0 && !hasMore) notFound();
  return (
    <>
    {hub && <JobsHubSections hub={hub} />}
    <div id="all-jobs" className={`mx-auto min-h-screen scroll-mt-4 py-8 text-text ${hub ? "max-w-[1120px] px-4 sm:px-6" : "max-w-5xl px-5 sm:px-8"}`}>
      {hub ? (
        <h2 className="text-2xl font-bold tracking-tight">All jobs, newest first</h2>
      ) : (
        <>
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.16em] text-accent">Direct from employers</p>
          <h1 className="max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">Fresh jobs, open to everyone.</h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-rn-muted">
            Read the full posting and apply on the company site. No subscription is required. Sign in only if you want Resunova to rank jobs against your resume.
          </p>
        </>
      )}
      {generatedAt && <p className="mt-3 text-[12px] text-rn-muted">Updated {new Date(generatedAt).toLocaleDateString("en-US", { dateStyle: "long" })}</p>}

      <section aria-label="Current job openings" className="mt-10 grid gap-3">
        {jobs.map((job) => (
          <article key={job.id} className="rounded-xl border border-border bg-surface p-5">
            <Link href={jobHref(job.id)} className="text-lg font-bold text-text no-underline hover:text-accent">{job.title}</Link>
            <p className="mt-1 text-sm font-semibold text-rn-muted">{job.company}</p>
            <p className="mt-2 text-sm text-dim">{[job.location, job.workModel].filter(Boolean).join(" · ") || "Location not specified"}</p>
          </article>
        ))}
        {jobs.length === 0 && <p className="rounded-xl border border-border bg-surface p-6 text-rn-muted">The latest job index is being refreshed.</p>}
      </section>

      {/* Real links, not load-on-scroll, so search engines can reach later pages. */}
      {(page > 1 || hasMore) && (
        <nav aria-label="Job list pages" className="mt-8 grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-sm font-semibold">
          <span>{page > 1 && <Link href={pageHref(page - 1)} className={PAGE_LINK}>Newer jobs</Link>}</span>
          <span className="text-dim">Page {page}</span>
          <span className="text-right">{hasMore && <Link href={pageHref(page + 1)} className={PAGE_LINK}>Older jobs</Link>}</span>
        </nav>
      )}
    </div>
    </>
  );
}
