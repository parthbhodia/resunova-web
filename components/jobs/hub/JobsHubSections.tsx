/**
 * The coloured sections above the public job list on /jobs/, drawn from the
 * stored daily summary (`lib/jobsHub.ts`). Rendered on the server: every number
 * and chart is in the HTML, so the page reads complete without JavaScript and
 * motion is CSS only (removed under prefers-reduced-motion in globals.css).
 *
 * Links go only to places that exist: a job's own page, the in-app feed's
 * company filter, the search, and two free tools. Cities and lists are counts
 * here; their own pages come later.
 *
 * Every count is "posted in the last N days and still open" as of the date the
 * summary was computed, and the page says that date. Never "today".
 */
import Link from "next/link";
import CompanyLogo from "@/components/CompanyLogo";
import { jobHref } from "@/lib/publicJobs";
import {
  JOBS_HEADLINE_COUNT, dayLabel, feedHref, fieldLabel, fmt, linePath, payLabel, percent,
  type HubJob, type JobsHub,
} from "@/lib/jobsHub";

const CITY_HUES: [string, string][] = [
  ["#1d4ed8", "#60a5fa"], ["#c2410c", "#fb923c"], ["#be123c", "#fb7185"], ["#4d7c0f", "#84cc16"],
  ["#b45309", "#f59e0b"], ["#047857", "#34d399"], ["#a21caf", "#e879f9"], ["#475569", "#94a3b8"],
];
const FIELD_HUES = ["#fb7185", "#60a5fa", "#fb923c", "#94a3b8", "#34d399", "#e879f9", "#fbbf24", "#a3e635"];

function JobCard({ job }: { job: HubJob }) {
  return (
    <Link href={jobHref(job.id)} className="jh-job">
      <CompanyLogo company={job.company} companyDomain={job.companyDomain} slug="" size={48} radius={12} />
      <span className="jh-job-body">
        <span className="jh-job-title">{job.title}</span>
        <span className="jh-job-co">{job.company}</span>
        <span className="jh-chips">
          {job.payTopUsd !== null && <span className="jh-chip jh-chip-pay">Up to {payLabel(job.payTopUsd)} a year</span>}
          {job.location && <span className="jh-chip">{job.location}</span>}
          {job.workModel === "remote" && <span className="jh-chip">Remote</span>}
        </span>
      </span>
    </Link>
  );
}

function Sparkline({ values, hues, id }: { values: number[]; hues: [string, string]; id: string }) {
  const max = Math.max(...values, 1);
  const bw = 200 / Math.max(values.length, 1);
  return (
    <svg className="jh-spark" viewBox="0 0 200 34" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={hues[1]} />
          <stop offset="1" stopColor={hues[0]} />
        </linearGradient>
      </defs>
      {values.map((v, j) => {
        const bh = Math.max(2, (v / max) * 32);
        return <rect key={j} x={j * bw + 1} y={34 - bh} width={Math.max(bw - 2, 1)} height={bh} rx={1.5} fill={`url(#${id})`} />;
      })}
    </svg>
  );
}

export default function JobsHubSections({ hub }: { hub: JobsHub }) {
  const { totals } = hub;
  const asOf = dayLabel(hub.generatedAt, "long");
  const days = hub.windowDays;
  const series = hub.daily.map((d) => d.count);
  const busiest = hub.daily.reduce<{ date: string; count: number } | null>(
    (best, d) => (!best || d.count > best.count ? d : best), null);
  const ticks = hub.daily.filter((_, i) => i % 7 === 0 || i === hub.daily.length - 1);
  const topField = hub.fields[0]?.count ?? 1;
  const real = hub.realOpenings;

  return (
    <div className="jh">
      {/* 1. Top band */}
      <section className="jh-top" aria-labelledby="jh-title">
        <div className="jh-wrap">
          <h1 id="jh-title" className="jh-h1">
            Find a job at the source: <em>{JOBS_HEADLINE_COUNT}</em> jobs from company career sites
          </h1>
          <form className="jh-search" action={feedHref.search} method="get" role="search">
            <input type="hidden" name="view" value="jobs" />
            <label htmlFor="jh-q" className="sr-only">Job title, skill or company</label>
            <input id="jh-q" className="jh-q" name="q" type="search" placeholder="Job title, skill or company" autoComplete="off" />
            <button type="submit">Search</button>
          </form>
          <p className="jh-asof">
            Read every posting free, then apply on the company site.
          </p>
        </div>
      </section>

      {/* 2. Featured jobs */}
      {hub.featured.length > 0 && (
        <section className="jh-sec" aria-labelledby="jh-featured">
          <div className="jh-wrap">
            <div className="jh-head">
              <div>
                <h2 id="jh-featured">Featured jobs</h2>
                <p className="jh-lead">Posted this week, with the pay the employer listed.</p>
              </div>
              <a className="jh-more" href="#all-jobs">See all jobs</a>
            </div>
            <div className="jh-jobs">
              {hub.featured.map((j) => <JobCard key={j.id} job={j} />)}
            </div>
          </div>
        </section>
      )}

      {/* 3. Job market */}
      <section className="jh-market" aria-labelledby="jh-market">
        <div className="jh-wrap">
          <h2 id="jh-market" className="jh-market-h2">Job market <span>{asOf}</span></h2>
          <div className="jh-mgrid">
            <div className="jh-panel">
              <div className="jh-kpi">
                <div className="jh-kpi-k">Open jobs posted in the last {days} days</div>
                <div className="jh-kpi-v">{fmt(totals.open)}</div>
              </div>
              <div className="jh-kpi">
                <div className="jh-kpi-k">Posted in the last 7 days</div>
                <div className="jh-kpi-v">{fmt(totals.week)}</div>
                {busiest && busiest.count > 0 && (
                  <div className="jh-kpi-s">Busiest day: {fmt(busiest.count)} on {dayLabel(busiest.date)}</div>
                )}
              </div>
            </div>
            {series.length > 1 && (
              <div className="jh-panel jh-span2">
                <div className="jh-ptitle">New jobs per day, last {series.length} days</div>
                <svg className="jh-chart" viewBox="0 0 600 170" preserveAspectRatio="none" role="img"
                     aria-label={`New jobs per day from ${dayLabel(hub.daily[0].date)} to ${dayLabel(hub.daily[hub.daily.length - 1].date)}`}>
                  <path d={`${linePath(series, 600, 170)} L 594 170 L 6 170 Z`} className="jh-chart-fill" />
                  <path d={linePath(series, 600, 170)} className="jh-chart-line" pathLength={1} />
                </svg>
                <div className="jh-axis">{ticks.map((d) => <span key={d.date}>{dayLabel(d.date)}</span>)}</div>
              </div>
            )}
            {hub.fields.length > 0 && (
              <div className="jh-panel jh-span2">
                <div className="jh-ptitle">Who is hiring, by field</div>
                <div className="jh-bars">
                  {hub.fields.map((f, i) => (
                    <div key={f.family} className="jh-bar">
                      <span>{fieldLabel(f.family)}</span>
                      <span className="jh-track">
                        <i style={{ width: `${(f.count / topField) * 100}%`, background: FIELD_HUES[i % FIELD_HUES.length] }} />
                      </span>
                      <b>{fmt(f.count)}</b>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {hub.latest.length > 0 && (
              <div className="jh-panel">
                <div className="jh-ptitle">Latest jobs</div>
                <ul className="jh-latest">
                  {hub.latest.slice(0, 5).map((j) => (
                    <li key={j.id}>
                      <Link href={jobHref(j.id)}>
                        <span className="jh-latest-t">{j.title}</span>
                        <span className="jh-latest-c">{[j.company, j.location].filter(Boolean).join(" · ")}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 4. Repost history */}
      {real && (
        <section className="jh-sec jh-real" aria-labelledby="jh-real">
          <div className="jh-wrap">
            <h2 id="jh-real">Openings with no repost history</h2>
            <p className="jh-lead">We keep the history of every posting, so we can see when one keeps coming back.</p>
            <div className="jh-realcard">
              <div className="jh-real-big">{percent(real.noReposts, real.checked)}%</div>
              <div>
                <p>
                  Of the {fmt(real.checked)} jobs posted this week that we could check, <b>{fmt(real.noReposts)}</b> have
                  never been taken down and put back up at the same place.
                </p>
                <p className="jh-real-small">
                  A job that keeps being reposted, or stays open for months, is often a ghost job. Sign in and we label those on every job card.
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 5. Cities and lists */}
      {(hub.metros.length > 0) && (
        <section className="jh-sec" aria-labelledby="jh-cities">
          <div className="jh-wrap">
            <div className="jh-head">
              <div>
                <h2 id="jh-cities">Jobs by city</h2>
                <p className="jh-lead">Bars show new jobs on each of the last {hub.metros[0].daily.length} days.</p>
              </div>
            </div>
            <ul className="jh-cities">
              {hub.metros.map((m, i) => (
                <li key={m.slug} className="jh-city">
                  <span className="jh-city-n">{fmt(m.count)}</span>
                  <span className="jh-city-t">{m.label}</span>
                  <Sparkline values={m.daily} hues={CITY_HUES[i % 8]} id={`jh-sp-${m.slug}`} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
      <section className="jh-sec jh-sec-tight" aria-label="Jobs by kind">
        <div className="jh-wrap">
          <ul className="jh-lists">
            <li className="jh-list" style={{ ["--a" as string]: "#065f46", ["--b" as string]: "#047857" }}>
              <span className="jh-list-t">Remote</span><span className="jh-list-d">Work from anywhere in the US</span>
              <span className="jh-list-n">{fmt(totals.remote)}</span>
            </li>
            <li className="jh-list" style={{ ["--a" as string]: "#1e3a8a", ["--b" as string]: "#1d4ed8" }}>
              <span className="jh-list-t">H-1B sponsors</span><span className="jh-list-d">Employers with a public H-1B filing record</span>
              <span className="jh-list-n">{fmt(totals.h1b)}</span>
            </li>
            <li className="jh-list" style={{ ["--a" as string]: "#9f1239", ["--b" as string]: "#be123c" }}>
              <span className="jh-list-t">Entry level</span><span className="jh-list-d">Marked entry level, or two years or less</span>
              <span className="jh-list-n">{fmt(totals.entry)}</span>
            </li>
            <li className="jh-list" style={{ ["--a" as string]: "#92400e", ["--b" as string]: "#b45309" }}>
              <span className="jh-list-t">$150k and up</span><span className="jh-list-d">Only where the pay is listed</span>
              <span className="jh-list-n">{fmt(totals.pay150k)}</span>
            </li>
          </ul>
        </div>
      </section>

      {/* 6. Companies */}
      {hub.companies.length > 0 && (
        <section className="jh-sec jh-brands" aria-labelledby="jh-companies">
          <div className="jh-wrap">
            <h2 id="jh-companies">Top companies hiring</h2>
            <p className="jh-lead">Open roles posted in the last {days} days, from their own career sites.</p>
            <ul className="jh-comps">
              {hub.companies.slice(0, 8).map((c) => (
                <li key={c.name} className="jh-comp">
                  <span className="jh-comp-top">
                    <CompanyLogo company={c.name} companyDomain={c.domain} slug="" size={44} radius={12} />
                    <span className="jh-comp-t">{c.name}</span>
                  </span>
                  <span className="jh-comp-j"><b>{fmt(c.count)}</b> open jobs</span>
                  <Link className="jh-comp-btn" href={feedHref.company(c.name)}>See jobs at {c.name}</Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* 7. Tools */}
      <section className="jh-sec" aria-labelledby="jh-tools">
        <div className="jh-wrap">
          <h2 id="jh-tools">Free tools for the search</h2>
          <ul className="jh-tools">
            <li className="jh-tool">
              <span className="jh-tool-t">Résumé score</span>
              <span className="jh-tool-d">See what a recruiter&apos;s screen would flag, line by line.</span>
              <Link href="/?view=analyze" className="jh-tool-go">Score my résumé</Link>
            </li>
            <li className="jh-tool">
              <span className="jh-tool-t">Résumé templates</span>
              <span className="jh-tool-d">Layouts that read well on screen and in hiring software.</span>
              <Link href="/templates/" className="jh-tool-go">Pick a template</Link>
            </li>
          </ul>
        </div>
      </section>
    </div>
  );
}
