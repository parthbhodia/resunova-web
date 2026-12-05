import Link from "next/link";
import BlogArticleLayout, { Section, TableOfContents, CTACard } from "@/components/blog/BlogArticleLayout";
import JsonLd from "@/components/seo/JsonLd";
import { createBlogPostMetadata } from "@/lib/atsBlogPosts";

export const metadata = createBlogPostMetadata("ghost-jobs-what-we-measured");

const FAQ_JSONLD = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: [
    {
      "@type": "Question",
      name: "What is a ghost job?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "A ghost job is a posting you can apply to that is not attached to a role anyone is currently hiring for. In practice it covers several different things: a req that was filled or frozen but never taken down, a talent-pool page dressed up as a vacancy, and a listing that is relisted on a schedule regardless of whether anyone was hired. Those are different problems with different tells, which is why a single ghost-job percentage is usually meaningless.",
      },
    },
    {
      "@type": "Question",
      name: "How long do job postings stay open?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Across 267,761 active US job postings measured on 2026-12-05, 32.7% first appeared in the last 30 days and 27.0% have been continuously open for 90 days or more. Because our own records start on 2026-06-12, every open-duration figure is a lower bound: a posting we describe as open for 90 days may have been open far longer before we first saw it.",
      },
    },
    {
      "@type": "Question",
      name: "How often is the same job reposted?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Of 68,002 postings whose repost history we computed, 89.3% had no earlier closed copy, 5.7% had exactly one, and 5.0% had two or more. The worst single case was a job reposted 37 times. Among jobs with two or more reposts, the median gap between reposts is 21 days.",
      },
    },
    {
      "@type": "Question",
      name: "Does a reposted job mean the job is fake?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "No, and this is the most common mistake in ghost-job coverage. For hourly and high-turnover roles, relisting every few weeks is continuous hiring rather than deception: a pizza chain relisting the same store job roughly every three weeks is genuinely hiring for that store every few weeks. A repost count tells you the posting is on a cycle. It does not tell you whether a person gets hired at the end of it.",
      },
    },
    {
      "@type": "Question",
      name: "Can you tell if a LinkedIn job posting is a ghost job?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Not from the listing itself, and we cannot measure LinkedIn directly: every posting we track comes from the employer's own applicant tracking system, which sits upstream of the job boards. What we can measure is the job underneath. Of 28,169 active US postings currently showing a posted date inside the last seven days, at least 2,672 of them, about one in ten, are relistings of a job that had already been posted and closed earlier, and those chains reach back a median of 66 days. A recent posted date is therefore a fact about the listing rather than about the role.",
      },
    },
    {
      "@type": "Question",
      name: "Can you trust the posted date on a job listing?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Not consistently. Some applicant tracking systems expose a date that is refreshed when an employer bumps the listing, while others keep showing the original creation date forever. We have also seen a single employer re-date its entire board on one day, which made hundreds of months-old listings read as new. The date a posting first appeared on the company's own careers site is a better signal than the date the posting displays.",
      },
    },
  ],
};

// ── data ─────────────────────────────────────────────────────────────────────
// Every figure below was queried live against the Resunova production jobs
// corpus on 2026-12-05. Active US postings only. Repost history is computed for
// recently-posted jobs, which is why the repost population (68,002) is smaller
// than the corpus (267,761); see the methodology section.

const CORPUS = "267,761";
const COMPUTED = "68,002";

const AGE_BUCKETS = [
  { label: "First seen under 30 days ago", value: 32.7, n: "87,629" },
  { label: "30 to 60 days ago", value: 20.3, n: "54,467" },
  { label: "60 to 90 days ago", value: 20.0, n: "53,455" },
  { label: "90 days or more", value: 27.0, n: "72,210" },
];

const REPOST_BUCKETS = [
  { label: "No earlier closed copy", value: 89.3, n: "60,752" },
  { label: "Reposted once", value: 5.7, n: "3,873" },
  { label: "Reposted 2 to 4 times", value: 3.3, n: "2,262" },
  { label: "Reposted 5 to 9 times", value: 1.4, n: "941" },
  { label: "Reposted 10 or more times", value: 0.3, n: "174" },
];

const REPEAT_OFFENDERS = [
  { company: "Domino's", jobs: "882", avg: "4.6", worst: "11" },
  { company: "H&M Group", jobs: "147", avg: "3.3", worst: "9" },
  { company: "Turner & Townsend", jobs: "112", avg: "6.4", worst: "12" },
  { company: "AccorHotel", jobs: "88", avg: "4.6", worst: "19" },
  { company: "Senior Resource Group", jobs: "64", avg: "7.6", worst: "18" },
  { company: "Accelschools", jobs: "58", avg: "7.3", worst: "17" },
];

// What a job board shows as this week's new jobs, against what the job's own
// history says. Repost history is computed for recently-posted jobs, so for this
// cohort specifically the coverage is near-total (28,081 of 28,169).
const FRESH_SHOWN = "28,169";
const FRESH_WITH_HISTORY = "28,081";
const FRESH_REPOSTS = "2,672";
const FRESH_MEDIAN_CHAIN = 66;

const CHAIN_AGE_BUCKETS = [
  { label: "Cycling 30 days or more", value: 82.9 },
  { label: "Cycling 60 days or more", value: 55.1 },
  { label: "Cycling 90 days or more", value: 34.3 },
];

const FRESH_BUT_OLD = [
  { company: "LifeStance", title: "Clinical Testing Neuropsychologist", reposts: "5", shown: "Dec 4", since: "Jun 20" },
  { company: "Paychex", title: "Sales Executive - HR Solutions", reposts: "2", shown: "Dec 2", since: "Jun 24" },
  { company: "GOAT Group", title: "Sneaker and Apparel Authenticator", reposts: "2", shown: "Dec 2", since: "Jun 27" },
  { company: "Kimberly-Clark", title: "Associate Trainee", reposts: "5", shown: "Dec 2", since: "Jun 28" },
  { company: "Perplexity AI", title: "Member of Technical Staff", reposts: "3", shown: "Nov 30", since: "Jun 28" },
  { company: "BAYADA", title: "1:1 Home Care LPN", reposts: "2", shown: "Dec 4", since: "Jul 2" },
];

function BarRow({ label, value, suffix, color = "var(--accent)", bold = false }: {
  label: string; value: number; suffix?: string; color?: string; bold?: boolean;
}) {
  const pct = Math.max(2, value);
  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 90px 96px", alignItems: "center", gap: 10 }}>
      <span style={{ fontSize: 13, color: "var(--text)", fontWeight: bold ? 700 : 500 }}>{label}</span>
      <div style={{ height: 10, borderRadius: 5, background: "var(--surface2)", overflow: "hidden" }}>
        <div style={{ height: "100%", width: `${pct}%`, borderRadius: 5, background: color }} />
      </div>
      <span style={{ fontSize: 13, color: "var(--muted)", textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
        {value}%{suffix ? ` · ${suffix}` : ""}
      </span>
    </div>
  );
}

function ChartCard({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <figure style={{ margin: "18px 0 6px", border: "1px solid var(--border)", borderRadius: 14, background: "var(--surface)", padding: "18px 20px" }}>
      <figcaption style={{ fontSize: 14, fontWeight: 700, color: "var(--text)", marginBottom: 14 }}>{title}</figcaption>
      <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>{children}</div>
      {note && <p style={{ fontSize: 12, color: "var(--dim)", margin: "12px 0 0", lineHeight: 1.5 }}>{note}</p>}
    </figure>
  );
}

function OffenderTable() {
  return (
    <figure style={{ margin: "18px 0 6px", border: "1px solid var(--border)", borderRadius: 14, background: "var(--surface)", padding: "18px 20px", overflowX: "auto" }}>
      <figcaption style={{ fontSize: 14, fontWeight: 700, color: "var(--text)", marginBottom: 14 }}>
        Employers with the most repeatedly reposted jobs
      </figcaption>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, minWidth: 420 }}>
        <thead>
          <tr>
            {["Employer", "Jobs reposted 2+ times", "Average reposts", "Worst single job"].map((h, i) => (
              <th key={h} style={{ textAlign: i === 0 ? "left" : "right", padding: "0 0 8px", color: "var(--dim)", fontSize: 12, fontWeight: 700, borderBottom: "1px solid var(--border)" }}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {REPEAT_OFFENDERS.map((row) => (
            <tr key={row.company}>
              <td style={{ padding: "9px 0", color: "var(--text)", fontWeight: 600, borderBottom: "1px solid var(--border)" }}>{row.company}</td>
              <td style={{ padding: "9px 0", textAlign: "right", color: "var(--muted)", fontVariantNumeric: "tabular-nums", borderBottom: "1px solid var(--border)" }}>{row.jobs}</td>
              <td style={{ padding: "9px 0", textAlign: "right", color: "var(--muted)", fontVariantNumeric: "tabular-nums", borderBottom: "1px solid var(--border)" }}>{row.avg}</td>
              <td style={{ padding: "9px 0", textAlign: "right", color: "var(--muted)", fontVariantNumeric: "tabular-nums", borderBottom: "1px solid var(--border)" }}>{row.worst}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p style={{ fontSize: 12, color: "var(--dim)", margin: "12px 0 0", lineHeight: 1.5 }}>
        Counted over the {COMPUTED} postings whose repost history we computed, on 2026-12-05. A repost here means an
        earlier copy of the same job description, at the same employer, title and location, that closed at least two days
        before this copy appeared. Several of these employers are high-turnover by nature, so read this as a measure of
        relisting cadence rather than an accusation.
      </p>
    </figure>
  );
}

// The worst repost chain in the corpus, read live on 2026-12-05.
const WORST_CASE = [
  { n: "40", l: "copies since 13 July, each with its own URL" },
  { n: "2.4", l: "days the average copy stays up" },
  { n: "3.6", l: "days between one copy and the next" },
  { n: "144", l: "days the vacancy has actually been open" },
];

function WorstCaseCard() {
  return (
    <figure style={{ margin: "18px 0 6px", border: "1px solid var(--border)", borderRadius: 14, background: "var(--surface)", padding: "18px 20px" }}>
      <figcaption style={{ fontSize: 14, fontWeight: 700, color: "var(--text)", marginBottom: 14 }}>
        Phalen Leadership Academies, &ldquo;26/27 Classroom Teacher&rdquo;, Indianapolis
      </figcaption>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 14 }}>
        {WORST_CASE.map((f) => (
          <div key={f.l}>
            <div style={{ fontSize: 26, fontWeight: 700, color: "var(--amber-ink)", fontVariantNumeric: "tabular-nums", lineHeight: 1.1 }}>{f.n}</div>
            <div style={{ fontSize: 12, color: "var(--muted)", lineHeight: 1.45, marginTop: 4 }}>{f.l}</div>
          </div>
        ))}
      </div>
      <p style={{ fontSize: 12, color: "var(--dim)", margin: "14px 0 0", lineHeight: 1.5 }}>
        Every copy carries a different URL and the gap between one closing and the next appearing is a median of one
        day. The longest any single copy survived was eight days.
      </p>
    </figure>
  );
}

function FreshButOldTable() {
  return (
    <figure style={{ margin: "18px 0 6px", border: "1px solid var(--border)", borderRadius: 14, background: "var(--surface)", padding: "18px 20px", overflowX: "auto" }}>
      <figcaption style={{ fontSize: 14, fontWeight: 700, color: "var(--text)", marginBottom: 14 }}>
        Jobs a board currently shows as posted this week
      </figcaption>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, minWidth: 300 }}>
        <thead>
          <tr>
            {["Employer and role", "Board shows", "Cycling since", "Reposts"].map((h, i) => (
              <th key={h} style={{ textAlign: i === 0 ? "left" : "right", padding: i === 0 ? "0 0 8px" : "0 0 8px 12px", color: "var(--dim)", fontSize: 12, fontWeight: 700, borderBottom: "1px solid var(--border)" }}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {FRESH_BUT_OLD.map((row) => (
            <tr key={`${row.company}-${row.title}`}>
              <td style={{ padding: "9px 10px 9px 0", borderBottom: "1px solid var(--border)" }}>
                <span style={{ display: "block", color: "var(--text)", fontWeight: 600 }}>{row.company}</span>
                <span style={{ display: "block", color: "var(--muted)", fontSize: 12, lineHeight: 1.35 }}>{row.title}</span>
              </td>
              <td style={{ padding: "9px 0 9px 12px", textAlign: "right", color: "var(--muted)", fontVariantNumeric: "tabular-nums", borderBottom: "1px solid var(--border)", whiteSpace: "nowrap" }}>{row.shown}</td>
              <td style={{ padding: "9px 0 9px 12px", textAlign: "right", color: "var(--text)", fontWeight: 600, fontVariantNumeric: "tabular-nums", borderBottom: "1px solid var(--border)", whiteSpace: "nowrap" }}>{row.since}</td>
              <td style={{ padding: "9px 0 9px 12px", textAlign: "right", color: "var(--muted)", fontVariantNumeric: "tabular-nums", borderBottom: "1px solid var(--border)" }}>{row.reposts}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p style={{ fontSize: 12, color: "var(--dim)", margin: "12px 0 0", lineHeight: 1.5 }}>
        Read live on 2026-12-05. Every row is an active posting whose own displayed date falls inside the last seven
        days, beside the date the first copy of that same job appeared. Several of these employers hire continuously by
        nature, so this is a measure of how little the displayed date tells you, not a claim that any one of these roles
        is fake.
      </p>
    </figure>
  );
}

// ── page ─────────────────────────────────────────────────────────────────────

export default function GhostJobsMeasuredPage() {
  return (
    <BlogArticleLayout
      slug="ghost-jobs-what-we-measured"
      title="We Measured Ghost Jobs Across 267,761 Live Job Postings"
      subtitle="Ghost jobs get discussed constantly and measured almost never. The numbers that circulate come from surveys of employers asked whether they do it, which is a question people answer badly. We watch 267,761 active US postings every day, so we counted the things you can actually count: how long a posting stays open, how often one job is relisted, and how much of it is deception rather than ordinary continuous hiring."
    >
      <JsonLd data={FAQ_JSONLD} />

      <p style={{ margin: "0 0 14px" }}>
        You apply to something that looks perfect. You hear nothing. Three months later the same posting is still up,
        still saying <em>Posted 2 days ago</em>. The obvious conclusion is that the job was never real.
      </p>

      <p style={{ margin: "0 0 14px" }}>
        Sometimes it was not. But <strong>ghost job</strong> has become a single label for at least four different
        things, and they have different causes, different tells, and different answers. So we measured them separately.
      </p>

      <TableOfContents
        items={[
          { id: "what-counts", label: "Four things, one label" },
          { id: "how-long", label: "27% have been open 90 days or more" },
          { id: "reposts", label: "How often one job comes back" },
          { id: "not-fake", label: "Why a repost is not proof of a fake job" },
          { id: "talent-pools", label: "The postings that are not jobs at all" },
          { id: "dates", label: "Why the posted date lies" },
          { id: "linkedin", label: "What this looks like on LinkedIn" },
          { id: "what-to-do", label: "What to do with this" },
          { id: "methodology", label: "Methodology and honest caveats" },
          { id: "faq", label: "FAQ" },
        ]}
      />

      <Section id="what-counts" title="Four things wearing one label">
        <p style={{ margin: "0 0 12px" }}>
          When people say ghost job they usually mean one of these, and conflating them is why the published numbers
          range from 2% to 70%:
        </p>
        <ol style={{ margin: "0 0 14px", paddingLeft: 22, lineHeight: 1.7 }}>
          <li><strong>The stale req.</strong> Filled or frozen months ago, never taken down. Nobody is reading the applications.</li>
          <li><strong>The talent pool.</strong> A permanent page collecting resumes for roles that may open later. Honest employers label it. Many do not.</li>
          <li><strong>The relist.</strong> The same job posted again every few weeks. Often continuous hiring, sometimes theatre.</li>
          <li><strong>The pipeline posting.</strong> A real req kept open to keep candidates arriving while a preferred internal candidate works through the process.</li>
        </ol>
        <p style={{ margin: "0 0 4px" }}>
          Only the first three leave a trace you can measure from the outside. The fourth is invisible to anyone without
          access to the employer&apos;s hiring system, so we make no claim about it, and neither should anyone else.
        </p>
      </Section>

      <Section id="how-long" title="27% of active US postings have been open 90 days or more">
        <p style={{ margin: "0 0 12px" }}>
          The cleanest measurable signal is age. We record the first day we see a posting on an employer&apos;s own
          careers site, and the day it disappears. That gives a real open duration that does not depend on the date the
          posting claims.
        </p>
        <ChartCard
          title="How long active US job postings have been continuously open"
          note={`Share of ${CORPUS} active US postings by the date we first saw them, queried on 2026-12-05. Because our records begin on 2026-06-12, the 90-day bucket is a floor, not a measurement: those postings have been open at least that long and in many cases much longer.`}
        >
          {AGE_BUCKETS.map((row, i) => (
            <BarRow
              key={row.label}
              label={row.label}
              value={row.value}
              suffix={row.n}
              color={i === 3 ? "var(--amber-ink)" : "var(--dim)"}
              bold={i === 3}
            />
          ))}
        </ChartCard>
        <p style={{ margin: "12px 0 0" }}>
          A third of the market is genuinely fresh. But <strong>72,210 postings</strong> have been sitting open for a
          quarter of a year or more. Some of those are real roles that are hard to fill. A posting open for three months
          with no change is still worth treating differently from one that went up on Tuesday.
        </p>
      </Section>

      <Section id="reposts" title="How often the same job comes back">
        <p style={{ margin: "0 0 12px" }}>
          The more interesting question is not how long one posting lives, but how many times the same job is taken down
          and put back up. We match a new posting against earlier closed ones using the job description text, the
          employer, the title and the location, and we only count the earlier copy as a repost if it closed at least two
          days before the new one appeared.
        </p>
        <ChartCard
          title="Earlier closed copies of the same job"
          note={`Share of the ${COMPUTED} postings whose repost history we computed, on 2026-12-05. Copies that were open at the same time are merged and counted as one posting rather than as reposts, because a chain relisting one job in six locations at once is one job in six places, not six reposts.`}
        >
          {REPOST_BUCKETS.map((row, i) => (
            <BarRow
              key={row.label}
              label={row.label}
              value={row.value}
              suffix={row.n}
              color={i === 0 ? "var(--dim)" : "var(--amber-ink)"}
              bold={i >= 2}
            />
          ))}
        </ChartCard>
        <p style={{ margin: "12px 0 12px" }}>
          So the honest headline is that <strong>roughly nine in ten postings are not reposts at all</strong>. One in
          twenty has been relisted twice or more. The tail is where it gets strange: <strong>174 postings</strong> have
          been relisted ten or more times, and the single worst case in the corpus is a job that has now been posted{" "}
          <strong>37 times</strong>.
        </p>
        <p style={{ margin: "0 0 12px" }}>
          That one is worth looking at directly, because the raw count is the least interesting thing about it.{" "}
          <strong>The vacancy has been open for 144 days, and no single posting of it has ever been more than eight
          days old.</strong> It posts, stays up about two days, closes, and returns the next day as a brand new URL.
          The job resets its own age every 3.6 days.
        </p>
        <WorstCaseCard />
        <p style={{ margin: "0 0 12px" }}>
          This is the case that justifies measuring repost chains at all, because it is invisible to every other test
          in this article. The long-open signal never sees it: each copy really is new, so by posting age it looks like
          one of the freshest jobs on the board. The talent-pool rule never sees it either, because that rule reads
          titles and this title says nothing. Only the chain catches it.
        </p>
        <p style={{ margin: "0 0 12px" }}>
          And the description says what it really is. There is no subject, no grade and no named school, just a
          network-wide call for teachers for the 2026/27 school year. It is a hiring pipeline wearing a single
          vacancy&rsquo;s clothes. The practice is not confined to one req either: the same employer cycles 16
          requisitions across 13 distinct titles, averaging 14.4 reposts each.
        </p>
        <p style={{ margin: "0 0 12px" }}>
          A charter school network genuinely does hire a great many teachers, so none of this is evidence
          of a fake job, and we are not accusing anyone of posting one. That is exactly why it is worth your
          attention: from the applicant&rsquo;s side, an honest employer&rsquo;s pipeline req and a ghost job look
          identical. Nothing on the listing tells you that you are joining wave 38.
        </p>
        <p style={{ margin: "0 0 12px" }}>
          Among jobs relisted twice or more, the median gap between reposts is <strong>21 days</strong>, and the median
          chain stretches back <strong>83 days</strong>. That is a rhythm, not an accident. Something is relisting these
          on a cycle.
        </p>
        <OffenderTable />
      </Section>

      <Section id="not-fake" title="Why a repost is not proof of a fake job">
        <p style={{ margin: "0 0 12px" }}>
          This is the part most ghost-job coverage gets wrong, and it is worth being blunt about it because the data
          above is easy to misuse.
        </p>
        <p style={{ margin: "0 0 12px" }}>
          Look at the top of that table. A pizza chain has 882 jobs relisted two or more times, on a median cadence of
          about three weeks. That is not deception. A store that needs drivers in March needs drivers again in April,
          because the person hired in March left. High-turnover hourly work genuinely produces a continuous relisting
          pattern, and treating every one of those as a fake job would write off a large part of the market that is
          actually hiring faster than anyone.
        </p>
        <p style={{ margin: "0 0 12px" }}>
          The same logic applies to staffing agencies, home-health providers and seasonal operations. A repost count
          tells you a posting is on a cycle. It does not tell you whether somebody gets hired at the end of the cycle,
          and from outside the employer&apos;s systems that distinction is unknowable.
        </p>
        <p style={{ margin: "0 0 4px" }}>
          Which is why, in our own product, we never turn these signals into a score. We count{" "}
          <strong>kinds of evidence</strong>, not points: a posting open unusually long, a title that is really a talent
          pool, a job relisted twice or more. One kind earns a cautious label, two earn a stronger one, and no label is
          never a claim that a job is real. Adding a reposted hourly job to a long-open corporate req to produce a
          single ghost percentage would be arithmetic on things that are not the same.
        </p>
      </Section>

      <Section id="talent-pools" title="The postings that are not jobs at all">
        <p style={{ margin: "0 0 12px" }}>
          The least ambiguous category is the one nobody argues about. <strong>1,015 active US postings</strong> in the
          corpus are not vacancies: their titles say so, with wording like <em>talent community</em>,{" "}
          <em>general application</em>, <em>future opening</em> or <em>expression of interest</em>.
        </p>
        <p style={{ margin: "0 0 12px" }}>
          These are not dishonest in themselves. An employer collecting resumes for roles that genuinely open later is
          doing something useful. The problem is purely that they sit in the same list, with the same Apply button, as
          jobs that exist today, so they consume the same effort while offering a different thing entirely.
        </p>
        <p style={{ margin: "0 0 4px" }}>
          Reading titles carefully is not a sophisticated technique, but it is reliable, and one glance separates the
          two. It is also a reminder that detection by title has limits: when we went through the titles this rule
          flags, three of them turned out to be real jobs whose actual work <em>is</em> running a talent network. Any
          automated rule in this space catches something it should not.
        </p>
      </Section>

      <Section id="dates" title="Why the posted date lies, and what to read instead">
        <p style={{ margin: "0 0 12px" }}>
          The date on a posting is the single most misleading field in a job listing, for an unglamorous reason:
          different applicant tracking systems treat it differently. Some expose a date that moves when an employer
          bumps the listing. Others keep showing the original creation date no matter what. So <em>Posted 2 days ago</em>{" "}
          on one board and the same phrase on another are not the same claim.
        </p>
        <p style={{ margin: "0 0 12px" }}>
          We see the consequences directly. Among postings that first appeared in the last week,{" "}
          <strong>15.6%</strong> carry a date that was refreshed 30 or more days after we first saw the job, meaning
          they looked new and were not. And we have watched a single large employer re-date its entire board on one day,
          which instantly made hundreds of months-old listings read as fresh to everyone looking at them.
        </p>
        <p style={{ margin: "0 0 4px" }}>
          The practical replacement is simple. Open the job on the company&apos;s own careers site rather than the
          aggregator. If the req number is low relative to the company&apos;s recent postings, or the same title appears
          on the board repeatedly with different req numbers, you are looking at a long-running or cyclical posting
          regardless of the date it shows.
        </p>
      </Section>

      <Section id="linkedin" title="What this looks like on LinkedIn">
        <p style={{ margin: "0 0 12px" }}>
          This is the version of the question we get asked most, so it is worth being exact about what we can and
          cannot see. We do not ingest LinkedIn. All {CORPUS}{" "}postings here come from employers&rsquo; own applicant
          tracking systems: Workday, Greenhouse, SmartRecruiters, Ashby, Lever and a dozen smaller ones. That is
          upstream of the job boards rather than downstream of them, so nothing below is a measurement of
          LinkedIn&rsquo;s interface. It is a measurement of the job sitting behind the listing, which is the thing you
          are actually deciding whether to apply to.
        </p>
        <p style={{ margin: "0 0 12px" }}>
          Right now {FRESH_SHOWN}{" "}active US postings display a posted date inside the last seven days. That is what
          &ldquo;this week&rsquo;s new jobs&rdquo; looks like on any board that reads from these systems. We have
          computed repost history for {FRESH_WITH_HISTORY} of them, which is effectively all of them, so this
          particular finding is not limited by the coverage gap described in the methodology below. Of those,{" "}
          <strong>{FRESH_REPOSTS}</strong>, about one in ten, are relistings of a job that had already been posted and
          closed earlier. Those chains reach back a median of <strong>{FRESH_MEDIAN_CHAIN} days</strong>.
        </p>
        <ChartCard
          title="Chain age of reposted jobs that a board shows as posted this week"
          note={`Share of the ${FRESH_REPOSTS} reposted postings whose first copy appeared at least this long before the date now displayed. Buckets are cumulative. Chains whose first copy lands on our data start are excluded from these shares, which removes 52 of them, because for those the chain is only as old as our records.`}
        >
          {CHAIN_AGE_BUCKETS.map((b) => (
            <BarRow key={b.label} label={b.label} value={b.value} color="var(--amber-ink)" />
          ))}
        </ChartCard>
        <p style={{ margin: "0 0 12px" }}>
          So <em>Posted 3 days ago</em> is a true statement about the listing and a misleading one about the role. The
          listing really is three days old. The vacancy has been cycling since the summer, and the people who applied
          to the previous three copies are not in the pile you are joining, because that pile was closed and thrown
          away with the old req.
        </p>
        <FreshButOldTable />
        <p style={{ margin: "0 0 12px" }}>
          The other number LinkedIn puts next to a job has its own version of this problem. The applicant count is not
          a count of applications: it counts people who clicked through to the application, including everyone who
          looked at the form and left.{" "}
          <Link href="/blog/linkedin-applicant-count-clicks-not-applications/" style={{ color: "var(--accent)", textDecoration: "underline" }}>
            We took that one apart separately
          </Link>
          . Taken together, the two figures a board shows beside a posting, the date and the applicant count, both mean
          something other than the obvious reading, and in both cases the error runs in the direction that makes you
          act faster.
        </p>
        <p style={{ margin: "0 0 4px" }}>
          Two honest limits. This is not evidence of deception, for the reason the repost section already gives: a role
          relisted every few weeks may be a job someone is genuinely hired into every few weeks. And one in ten is a
          floor rather than a ceiling, because our repost rule only matches a previous copy with the same description,
          employer, title and location. An employer who edits the job description before relisting it does not show up
          in that count at all.
        </p>
      </Section>

      <CTACard
        heading="Check your resume against the posting before you spend an hour on it"
        body="Our scan reads the posting's actual stated requirements and tells you which ones your resume evidences and which it does not. It takes under a minute, so a long-open posting costs you a minute instead of an afternoon."
        href="/?view=analyze"
        cta="Scan my resume free"
      />

      <Section id="what-to-do" title="What to actually do with this">
        <ul style={{ margin: "0 0 4px", paddingLeft: 22, lineHeight: 1.8 }}>
          <li>
            <strong>Spend your best effort on the fresh third.</strong> 32.7% of active postings first appeared in the
            last 30 days. That is a large, genuinely live market and it is where a tailored application pays for itself.
          </li>
          <li>
            <strong>Read titles before you read descriptions.</strong> A talent pool announces itself in its title, and
            spotting one costs you two seconds.
          </li>
          <li>
            <strong>Treat the displayed date as unverified.</strong> Check the posting on the employer&apos;s own site,
            where the req history is visible.
          </li>
          <li>
            <strong>Do not write off a reposted job in a high-turnover field.</strong> In hourly and seasonal work,
            relisting every three weeks is the signature of an employer who is actually hiring.
          </li>
          <li>
            <strong>Apply anyway when the role is genuinely right, and stop waiting on it.</strong> You cannot tell a
            pipeline posting from a real one from outside, so the only rational response is to apply and keep moving
            rather than treat one application as a plan.
          </li>
        </ul>
      </Section>

      <Section id="methodology" title="Methodology and honest caveats">
        <p style={{ margin: "0 0 12px" }}>
          Every number in this article was queried against our production jobs corpus on <strong>2026-12-05</strong>,
          restricted to active postings in the United States. The corpus is built by reading employers&apos; own
          applicant tracking systems directly rather than scraping aggregators, which is what lets us record when a
          posting appears and disappears.
        </p>
        <p style={{ margin: "0 0 12px" }}>
          <strong>Open durations are lower bounds.</strong> Our records begin on 2026-06-12. A posting we describe as
          open for 90 days has been open <em>at least</em> 90 days; we cannot see how long it was up before we started
          watching. Every age figure here understates the truth, and the 90-day bucket understates it most.
        </p>
        <p style={{ margin: "0 0 12px" }}>
          <strong>The repost population is smaller than the corpus, and this matters.</strong> Repost history is
          computed for recently-posted jobs, so the {COMPUTED} postings in the repost figures are not a random sample of
          the {CORPUS}. They skew recent by construction. One direct consequence is worth stating plainly: because a
          posting with a computed repost count is recent, and the long-open signal requires an old posting, the two
          signals almost never co-occur in the data we have. We therefore make <em>no</em> claim about how many postings
          carry both kinds of evidence at once, and any figure of that shape would be an artifact of how the two were
          measured rather than a finding.
        </p>
        <p style={{ margin: "0 0 12px" }}>
          <strong>Repost matching is deliberately strict.</strong> We require the same job description text, employer,
          title and location, plus a two-day gap between the old copy closing and the new one appearing. Copies open at
          the same time are merged into one posting. Strictness means we undercount: a repost with an edited description
          does not match, so the real relisting rate is higher than 5.0%.
        </p>
        <p style={{ margin: "0 0 12px" }}>
          <strong>Talent-pool detection reads the title only</strong>, so it misses any page that buries its nature in
          the description.
        </p>
        <p style={{ margin: "0 0 12px" }}>
          <strong>We cannot see hiring outcomes at all.</strong> Nothing here measures whether a person was hired. That
          is the question everybody actually wants answered about ghost jobs, and no amount of outside observation can
          answer it. Any article claiming otherwise is either using employer self-reports or guessing.
        </p>
        <p style={{ margin: "0 0 4px" }}>
          More about how the corpus is collected and what we will and will not claim from it is on our{" "}
          <Link href="/blog/methodology/" style={{ color: "var(--accent)" }}>
            methodology page
          </Link>
          .
        </p>
      </Section>

      <Section id="faq" title="FAQ">
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {FAQ_JSONLD.mainEntity.map((entry) => (
            <div key={entry.name}>
              <h3 style={{ fontSize: 16, fontWeight: 700, color: "var(--text)", margin: "0 0 6px" }}>{entry.name}</h3>
              <p style={{ fontSize: 15, color: "var(--muted)", margin: 0, lineHeight: 1.65 }}>
                {entry.acceptedAnswer.text}
              </p>
            </div>
          ))}
        </div>
      </Section>

      <p style={{ margin: "26px 0 0", fontSize: 14, color: "var(--dim)" }}>
        Questions about the methodology, or want the query behind a number here? Reach us via the{" "}
        <Link href="/contact/" style={{ color: "var(--accent)" }}>
          contact page
        </Link>
        .
      </p>
    </BlogArticleLayout>
  );
}
