import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { CSSProperties, ReactNode } from "react";
import CompanyLogo from "@/components/CompanyLogo";
import JobViewRecorder from "@/components/seo/JobViewRecorder";
import JsonLd from "@/components/seo/JsonLd";
import OpenJobInApp from "@/components/seo/OpenJobInApp";
import SimilarJobsCards from "@/components/seo/SimilarJobsCards";
import { AccountAction, MatchResumeAction, PublicApplyLink, ReaderText } from "@/components/seo/PublicJobActions";
import {
  IconExternal, IconPin, JobChip, JobDescriptionBlocks, JobFact,
  jobActionPrimary, jobActionSecondary, jobCardHeading, jobCardPad,
} from "@/components/jobs/JobPresentation";
import { Card, CardContent } from "@/components/ui/card";
import { SITE_URL } from "@/lib/brand";
import { SEN_LABEL, WM_LABEL, employmentTypeLabel, formatPostedAt, formatSalaryFull } from "@/lib/jobFacts";
import { FREE_SCAN_DAILY_LIMIT } from "@/lib/planLimits";
import { schemaCountry, schemaEmploymentType } from "@/lib/jobSchema";
import { fetchMoreAtCompany, fetchPublicJob, fetchSimilarJobs, isIndexablePosting, jobHref, type PublicJob } from "@/lib/publicJobs";

// Rendered when first asked for, then cached for a day. Nothing is generated
// at build time, so a deploy never depends on the API being up and never
// replaces the set of pages that exist: any posting the API holds as open has a
// page, whether or not it existed at the last deploy. These must stay literals
// (Next reads them statically); `components/__tests__/publicJobPage.test.tsx`
// pins the 86400 to JOB_REVALIDATE_SECONDS.
export const dynamicParams = true;
export const revalidate = 86400;

export function generateStaticParams() {
  return [];
}

function canonicalFor(id: string) {
  return `${SITE_URL}${jobHref(id)}/`;
}

function summary(job: PublicJob) {
  const text = job.description.replace(/\s+/g, " ").trim();
  const prefix = `${job.title} at ${job.company}${job.location ? ` in ${job.location}` : ""}. `;
  return `${prefix}${text}`.slice(0, 158).trimEnd();
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const job = await fetchPublicJob(id);
  if (!job) return { title: "Job not found", robots: { index: false, follow: false } };
  const canonical = canonicalFor(job.id);
  const description = summary(job);
  return {
    title: `${job.title} at ${job.company}`,
    description,
    alternates: { canonical },
    // An open posting with no date, apply link or real location is thin. It
    // still renders for the person who has the link; it is just not offered to
    // a search index.
    robots: { index: isIndexablePosting(job), follow: true },
    openGraph: { type: "website", url: canonical, title: `${job.title} at ${job.company}`, description },
  };
}

// Lets search show "Resunova › Jobs › <role>" in place of the bare URL. Only
// on pages offered to the index, like the JobPosting block beside it.
function breadcrumbSchema(job: PublicJob) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name: "Jobs", item: `${SITE_URL}/jobs/` },
      { "@type": "ListItem", position: 3, name: `${job.title} at ${job.company}`, item: canonicalFor(job.id) },
    ],
  };
}

function jobPostingSchema(job: PublicJob) {
  const domain = /^[a-z0-9.-]+$/i.test(job.companyDomain) ? `https://${job.companyDomain}` : undefined;
  const salaryPeriod = job.salaryPeriod?.toUpperCase();
  const salaryUnit = salaryPeriod && ["HOUR", "DAY", "WEEK", "MONTH", "YEAR"].includes(salaryPeriod)
    ? salaryPeriod
    : undefined;
  const hasSalary = !!salaryUnit && (typeof job.salaryMin === "number" || typeof job.salaryMax === "number");
  return {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: job.title,
    description: job.description,
    datePosted: job.postedAt,
    // No `validThrough`: the API holds no closing date, and Google says to leave
    // it out when the expiry is unknown. A guess goes stale while the job is
    // still open. A closed job is a 404 here, which is how it gets retired.
    directApply: false,
    employmentType: schemaEmploymentType(job.employmentType),
    hiringOrganization: { "@type": "Organization", name: job.company, sameAs: domain },
    jobLocation: job.location ? { "@type": "Place", address: { "@type": "PostalAddress", addressLocality: job.location, addressCountry: schemaCountry(job.location) } } : undefined,
    industry: job.industry || undefined,
    baseSalary: hasSalary ? {
      "@type": "MonetaryAmount",
      currency: job.salaryCurrency || "USD",
      value: {
        "@type": "QuantitativeValue",
        minValue: job.salaryMin ?? undefined,
        maxValue: job.salaryMax ?? undefined,
        unitText: salaryUnit,
      },
    } : undefined,
    url: canonicalFor(job.id),
    isAccessibleForFree: true,
  };
}

// ── Look ───────────────────────────────────────────────────────────────────
// The card padding, heading, action buttons and icons are IMPORTED from
// `components/jobs/JobPresentation.tsx`, which the in-app job pane renders too,
// so a person who arrives from search and then signs in sees one product. They
// used to be hand-copied here under a comment claiming as much, which is how
// they drifted.
//
// ⚠️ STILL A MIRROR, deliberately: `RailCard` below and the in-app pane's three
// rail cards are the same 22px/24px card with a 15px heading, except that two of
// its three have drifted to 20px/22px and all three put their title in a `div`
// rather than a heading. Sharing it is a restructure, not a lift — their headers
// carry icons and their bodies differ — so it is left for its own change.

const BODY: CSSProperties = { fontSize: 13, lineHeight: 1.5, color: "var(--muted)", margin: 0, textWrap: "pretty" };

function RailCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardContent style={{ padding: "22px 24px", display: "flex", flexDirection: "column", gap: 12 }}>
        <h2 style={{ ...jobCardHeading, fontSize: 15, margin: 0 }}>{title}</h2>
        {children}
      </CardContent>
    </Card>
  );
}

export default async function PublicJobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // null = closed or unknown: a real 404, which the not-found page turns into
  // "no longer listed" for a person and which tells search to drop the URL.
  // An API that cannot answer throws instead, so it is never cached as a 404.
  const job = await fetchPublicJob(id);
  if (!job) notFound();

  const salary = formatSalaryFull(job);
  const jobType = employmentTypeLabel(job.employmentType);
  const workModel = job.workModel ? WM_LABEL[job.workModel] ?? null : null;
  const level = job.seniority ? SEN_LABEL[job.seniority] ?? null : null;
  const posted = formatPostedAt(job.postedAt);
  const inApp = `/?view=jobs&job=${encodeURIComponent(job.id)}`;
  const applyJob = { id: job.id, company: job.company, url: job.url, jd: job.description };
  const requirements = job.totalRequirements ?? 0;
  // Neither throws, and each asks only for the few rows its card shows. Never the
  // full list of postings: see components/seo/SimilarJobsCards.tsx.
  const [nearest, atCompany] = await Promise.all([fetchSimilarJobs(job.id), fetchMoreAtCompany(job.id)]);

  return (
    <div className="mx-auto min-h-screen max-w-6xl px-4 py-8 text-text sm:px-6">
      {isIndexablePosting(job) && <JsonLd data={[jobPostingSchema(job), breadcrumbSchema(job)]} />}
      <JobViewRecorder postingId={job.id} />
      <OpenJobInApp id={job.id} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <article className="flex min-w-0 flex-col gap-5">
          {/* Header: title, company, place and work model, pay and type, apply */}
          <Card>
            <CardContent style={{ ...jobCardPad, display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ display: "flex", gap: 16, alignItems: "flex-start" }}>
                <CompanyLogo company={job.company} companyDomain={job.companyDomain} slug={job.companySlug} size={56} radius={12} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <h1 style={{ fontSize: 24, fontWeight: 700, color: "var(--text)", margin: 0, lineHeight: 1.2 }}>{job.title}</h1>
                  <p style={{ margin: "6px 0 0", fontSize: 14, fontWeight: 600, color: "var(--text)" }}>{job.company}</p>
                  {(job.location || workModel) && (
                    <p style={{ display: "flex", alignItems: "center", gap: 8, margin: "6px 0 0", fontSize: 14, color: "var(--muted)" }}>
                      <IconPin />
                      <span>{[job.location, workModel ? `${workModel} work` : ""].filter(Boolean).join("  ·  ")}</span>
                    </p>
                  )}
                  {(salary || jobType) && (
                    <p style={{ margin: "8px 0 0", fontSize: 14, fontWeight: 600, color: "var(--text)" }}>
                      {[salary, jobType].filter(Boolean).join("  ·  ")}
                    </p>
                  )}
                </div>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 2 }}>
                <PublicApplyLink job={applyJob} style={jobActionPrimary}>
                  Apply on company site <IconExternal />
                </PublicApplyLink>
                {/*
                  Reader-aware, same as the rail's. A plain link reading "Match
                  your résumé" was shown to everyone, so a signed-out visitor
                  was told to match a résumé we do not have and sent to the
                  in-app view — while the rail two inches down told the same
                  person to upload one. One job, one page, two stories.
                */}
                <MatchResumeAction jd={job.description} inAppHref={inApp} style={jobActionSecondary} />
                {/*
                  A way into the app for everyone, signed in or not: the feed
                  opens on this job with search and filters around it. Nofollow
                  so crawlers spend their time on job pages, not on a query URL
                  per posting.
                */}
                <Link href={inApp} prefetch={false} rel="nofollow" style={jobActionSecondary}>
                  Open in job feed
                </Link>
              </div>
              {posted && <p style={{ margin: 0, fontSize: 12, color: "var(--muted)" }}>Posted {posted}</p>}
            </CardContent>
          </Card>

          {/* Job details: only the facts this posting actually states */}
          {(salary || jobType || workModel || level || job.industry) && (
            <Card>
              <CardContent style={jobCardPad}>
                <h2 style={jobCardHeading}>Job details</h2>
                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                  {salary && (
                    <JobFact label="Pay">
                      <JobChip>{salary}</JobChip>
                      {job.salarySource && (
                        <span style={{ fontSize: 12, color: "var(--muted)" }}>
                          {job.salarySource === "jd" ? "Estimated from the job description" : "Listed by the company"}
                        </span>
                      )}
                    </JobFact>
                  )}
                  {jobType && <JobFact label="Job type"><JobChip>{jobType}</JobChip></JobFact>}
                  {workModel && <JobFact label="Work model"><JobChip>{workModel}</JobChip></JobFact>}
                  {level && <JobFact label="Level"><JobChip>{level}</JobChip></JobFact>}
                  {job.industry && <JobFact label="Industry"><JobChip>{job.industry}</JobChip></JobFact>}
                </div>
              </CardContent>
            </Card>
          )}

          {/* The whole description, in the HTML: this is what search reads */}
          <Card>
            <CardContent style={jobCardPad}>
              <h2 style={jobCardHeading}>Full job description</h2>
              <JobDescriptionBlocks text={job.description} />
            </CardContent>
          </Card>
        </article>

        <aside className="flex min-w-0 flex-col gap-5 lg:sticky lg:top-6">
          <RailCard title="Scan to match">
            <p style={BODY}>
              {requirements > 0
                ? `${requirements} requirement${requirements === 1 ? "" : "s"} extracted from this posting. Scan your résumé to see which ones you already cover.`
                : "Scan your résumé to see how well it matches this role."}
            </p>
            {/* A pitch for the free tier is noise to somebody already on it. */}
            <ReaderText style={BODY} signedOut={`Free with an account, ${FREE_SCAN_DAILY_LIMIT} scans a day.`} />
            <MatchResumeAction
              jd={job.description}
              inAppHref={inApp}
              style={{ ...jobActionPrimary, width: "100%" }}
            />
            <PublicApplyLink job={applyJob} style={{ ...jobActionSecondary, width: "100%" }}>
              Apply on company site <IconExternal />
            </PublicApplyLink>
          </RailCard>

          <RailCard title="Prepare for your interview">
            <p style={BODY}>
              Questions for {job.company} built from your résumé and this posting, with STAR+R answer outlines.
            </p>
            <AccountAction ask="interview_prep" signedInHref={inApp} style={{ ...jobActionPrimary, width: "100%" }}>
              Generate prep kit
            </AccountAction>
          </RailCard>

          <RailCard title="Hiring contacts">
            <ReaderText
              style={BODY}
              signedOut="Sign in to check for a recruiter or HR contact for this role."
              signedIn="See whether we have a recruiter or HR contact for this role."
            />
            <AccountAction
              ask="contacts"
              signedInHref={inApp}
              signedInLabel="View contacts"
              style={{ ...jobActionSecondary, width: "100%" }}
            >
              Sign in to view contacts
            </AccountAction>
          </RailCard>

          {/*
            A visitor arriving from search has two exits, and both leave the
            site: apply on the company's page, or sign up. This is a third that
            stays. It also interlinks pages that are otherwise near-orphans in
            the sitemap, which is arguably the larger win.

            Renders nothing when the API has no answer or too few postings
            are near this one. It must never be able to fail the page.
          */}
          <SimilarJobsCards job={job} nearest={nearest} atCompany={atCompany} />
        </aside>
      </div>
    </div>
  );
}
