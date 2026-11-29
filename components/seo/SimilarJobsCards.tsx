/**
 * "Similar roles" and "More roles at X" on a public job page.
 *
 * "Similar roles" shows the API's embedding neighbours (`nearest`) when there
 * are enough of them, and otherwise ranks the public index by title words.
 *
 * ⚠️ THE INDEX FETCH THROWS. `fetchPublicJobIndex` raises when the API cannot
 * be reached, deliberately, so an outage is never cached as "the board is
 * empty". That is right for `/jobs/`, whose whole job is the list, and fatal
 * here: an unguarded call would turn a routine API blip into a 500 on every
 * job page, taking down the thing a visitor actually came for in order to
 * render a sidebar they did not ask for. A supporting card must degrade to
 * nothing. Hence the try/catch, and hence this comment, because the catch
 * looks like the kind of thing a later tidy-up removes.
 *
 * Nothing here claims a match. The reader is signed out with no résumé on
 * file, so each row states facts about the POSTING and never how well it fits
 * the person reading it. See lib/similarJobs.ts for the rules.
 */
import Link from "next/link";
import type { CSSProperties } from "react";
import CompanyLogo from "@/components/CompanyLogo";
import { Card, CardContent } from "@/components/ui/card";
import { WM_LABEL, employmentTypeLabel } from "@/lib/jobFacts";
import { fetchPublicJobIndex, jobHref, type PublicJob, type SimilarJob } from "@/lib/publicJobs";
import { MAX_SIMILAR, MIN_SIMILAR, pickMoreAtCompany, pickSimilarJobs, similarityReason } from "@/lib/similarJobs";

const CARD: CSSProperties = { padding: "22px 24px", display: "flex", flexDirection: "column", gap: 12 };
const HEAD: CSSProperties = { fontSize: 15, fontWeight: 700, color: "var(--text)", margin: 0 };
const ROW: CSSProperties = {
  display: "flex", gap: 10, alignItems: "flex-start",
  // 44px is the hit-area floor used across this repo. A row of text is still a
  // tap target.
  minHeight: 44, padding: "6px 0", textDecoration: "none", color: "inherit",
};
const TITLE: CSSProperties = { fontSize: 13, fontWeight: 650, color: "var(--text)", lineHeight: 1.35, margin: 0 };
const META: CSSProperties = { fontSize: 12, color: "var(--muted)", lineHeight: 1.4, margin: "2px 0 0" };

const LABELS = {
  workModel: (v: string) => WM_LABEL[v] ?? null,
  employmentType: (v: string) => employmentTypeLabel(v),
};

function JobRow({ job }: { job: SimilarJob }) {
  const reason = similarityReason(job, LABELS);
  return (
    <Link href={`${jobHref(job.id)}/`} style={ROW}>
      <CompanyLogo company={job.company} companyDomain={job.companyDomain} slug={job.companySlug} size={28} radius={7} />
      <span style={{ minWidth: 0 }}>
        {/*
          minWidth:0 on the text column, because a long unbroken title or an
          employer with no spaces would otherwise push this card wider than the
          rail. The referral desk shipped exactly that bug.
        */}
        <span style={{ ...TITLE, display: "block", overflowWrap: "anywhere" }}>{job.title}</span>
        <span style={{ ...META, display: "block", overflowWrap: "anywhere" }}>
          {job.company}{reason ? ` · ${reason}` : ""}
        </span>
      </span>
    </Link>
  );
}

/**
 * The pool, or an empty one.
 *
 * ⚠️ SEPARATE FROM THE COMPONENT ON PURPOSE, twice over. First, the component
 * stays synchronous and pure, so it can be unit-tested: an async component
 * rendered in jsdom raises "async Client Component" and takes the page's whole
 * test file down with it, which is exactly what happened. Second, the catch
 * lives at the one call site that can throw rather than being spread through a
 * render.
 */
export async function loadSimilarPool(): Promise<PublicJob[]> {
  try {
    return (await fetchPublicJobIndex()).jobs;
  } catch {
    // See the header. No card beats a broken page.
    return [];
  }
}

export default function SimilarJobsCards({ job, pool, nearest }: {
  job: PublicJob;
  pool: readonly PublicJob[];
  /** From `fetchSimilarJobs`, closest first; null or absent when there is no answer. */
  nearest?: readonly SimilarJob[] | null;
}) {
  const neighbours = (nearest ?? []).filter((row) => row.id !== job.id).slice(0, MAX_SIMILAR);
  const similar = neighbours.length >= MIN_SIMILAR ? neighbours : pickSimilarJobs(job, pool);
  const atCompany = pickMoreAtCompany(job, pool);

  // A heading over one link reads as a section that failed to load.
  const showSimilar = similar.length >= MIN_SIMILAR;
  const showCompany = atCompany.length >= MIN_SIMILAR;
  if (!showSimilar && !showCompany) return null;

  return (
    <>
      {showSimilar && (
        <Card>
          <CardContent style={CARD}>
            <h2 style={HEAD}>Similar roles</h2>
            <div style={{ display: "flex", flexDirection: "column" }}>
              {similar.map((row) => <JobRow key={row.id} job={row} />)}
            </div>
          </CardContent>
        </Card>
      )}
      {showCompany && (
        <Card>
          <CardContent style={CARD}>
            <h2 style={HEAD}>More roles at {job.company}</h2>
            <div style={{ display: "flex", flexDirection: "column" }}>
              {atCompany.map((row) => <JobRow key={row.id} job={row} />)}
            </div>
          </CardContent>
        </Card>
      )}
    </>
  );
}
