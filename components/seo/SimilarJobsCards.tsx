/**
 * "Similar roles" on a public job page: the API's nearest postings at other
 * employers, from `fetchSimilarJobs` (a few small rows, at most MAX_SIMILAR).
 *
 * ⚠️ THIS CARD MUST NEVER READ THE FULL LIST OF POSTINGS. It used to rank the
 * whole public index by title words and pick "More roles at X" from it. That
 * index is about 5 MB, over Next's 2 MB data-cache limit, so it was downloaded
 * again on every page render, and crawlers render job pages about twice a
 * second: most of a $41 week of Railway egress came from this one card. The
 * page test fails if the job page reads the index again. A "More roles at X"
 * card needs a small per-company endpoint on the API first.
 *
 * Nothing here claims a match. The reader is signed out with no résumé on
 * file, so each row states facts about the POSTING and never how well it fits
 * the person reading it.
 */
import Link from "next/link";
import type { CSSProperties } from "react";
import CompanyLogo from "@/components/CompanyLogo";
import { Card, CardContent } from "@/components/ui/card";
import { WM_LABEL, employmentTypeLabel } from "@/lib/jobFacts";
import { jobHref, type PublicJob, type SimilarJob } from "@/lib/publicJobs";
import { MAX_SIMILAR, MIN_SIMILAR, similarityReason } from "@/lib/similarJobs";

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

export default function SimilarJobsCards({ job, nearest }: {
  job: PublicJob;
  /** From `fetchSimilarJobs`, closest first; null or absent when there is no answer. */
  nearest?: readonly SimilarJob[] | null;
}) {
  const similar = (nearest ?? []).filter((row) => row.id !== job.id).slice(0, MAX_SIMILAR);
  // A heading over one link reads as a section that failed to load.
  if (similar.length < MIN_SIMILAR) return null;

  return (
    <Card>
      <CardContent style={CARD}>
        <h2 style={HEAD}>Similar roles</h2>
        <div style={{ display: "flex", flexDirection: "column" }}>
          {similar.map((row) => <JobRow key={row.id} job={row} />)}
        </div>
      </CardContent>
    </Card>
  );
}
