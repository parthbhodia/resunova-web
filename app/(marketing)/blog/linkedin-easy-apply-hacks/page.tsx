import Link from "next/link";
import BlogArticleLayout, { Section, TableOfContents, CTACard } from "@/components/blog/BlogArticleLayout";
import JsonLd from "@/components/seo/JsonLd";
import { createBlogPostMetadata } from "@/lib/atsBlogPosts";

export const metadata = createBlogPostMetadata("linkedin-easy-apply-hacks");

const FAQ_JSONLD = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: [
    {
      "@type": "Question",
      name: "Is it better to apply through LinkedIn Easy Apply or on the company website?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "It depends on which kind of posting it is. When Easy Apply submits the application inside LinkedIn, it is a genuine application and the convenience is real. When the Apply button sends you to the employer's own careers site, the application happens there and LinkedIn is only a referral link, so going straight to the company's board gives you the same application with more control over the resume file, the cover letter and the screening answers. The signal to look for is whether the button opens a LinkedIn dialog or a new tab on another domain.",
      },
    },
    {
      "@type": "Question",
      name: "How can I tell how old a job posting really is?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Open it on the employer's own careers site rather than the aggregator. Posted dates are unreliable because applicant tracking systems disagree about what the field means: some refresh it when an employer bumps a listing and some keep showing the original creation date forever. Among postings in our corpus that first appeared in the last week, 16% carried a date that had been refreshed 30 or more days after we first saw the job.",
      },
    },
    {
      "@type": "Question",
      name: "Should I apply to a job that has been open for months?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Apply if the role genuinely fits, but do not build your week around it. In our corpus of active US postings, 27% have been continuously open for 90 days or more, while 33% first appeared in the last 30 days. Both groups contain real jobs, but a tailored application is worth more in the fresh group, so that is where your best hour should go.",
      },
    },
    {
      "@type": "Question",
      name: "Does the number of applicants on LinkedIn matter?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Less than it appears. For postings that redirect to a company's own site, LinkedIn's own Recruiter documentation states it keeps no record of who applied, and recruiters who have tested the counter report that it increments on the Apply click rather than on a completed application. Combined with employer survey data showing a large share of received resumes do not meet the stated requirements, a high applicant count is a much smaller number of real competitors than it looks.",
      },
    },
  ],
};

function HackCard({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "34px minmax(0,1fr)", gap: 14, alignItems: "start", margin: "0 0 20px" }}>
      <span
        aria-hidden="true"
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: 30,
          height: 30,
          borderRadius: 999,
          background: "var(--accent-bg)",
          color: "var(--accent-ink)",
          fontSize: 14,
          fontWeight: 800,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {n}
      </span>
      <div>
        <h3 style={{ fontSize: 17, fontWeight: 700, color: "var(--text)", margin: "3px 0 7px", letterSpacing: -0.2 }}>{title}</h3>
        <div style={{ fontSize: 15, color: "var(--muted)", lineHeight: 1.68 }}>{children}</div>
      </div>
    </div>
  );
}

function FactStrip() {
  const facts = [
    { v: "27%", l: "of active US postings have been open 90 days or more" },
    { v: "16%", l: "of apparently new postings carry a refreshed date" },
    { v: "21 days", l: "median gap between reposts of the same job" },
    { v: "<1%", l: "of active US postings are talent pools, not vacancies" },
  ];
  return (
    <figure style={{ margin: "18px 0 6px", border: "1px solid var(--border)", borderRadius: 14, background: "var(--surface)", padding: "18px 20px" }}>
      <figcaption style={{ fontSize: 14, fontWeight: 700, color: "var(--text)", marginBottom: 14 }}>
        The numbers these hacks are built on
      </figcaption>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 14 }}>
        {facts.map((f) => (
          <div key={f.l}>
            <div style={{ fontSize: 22, fontWeight: 800, color: "var(--text)", letterSpacing: -0.5, fontVariantNumeric: "tabular-nums" }}>{f.v}</div>
            <div style={{ fontSize: 12, color: "var(--dim)", lineHeight: 1.5, marginTop: 3 }}>{f.l}</div>
          </div>
        ))}
      </div>
      <p style={{ fontSize: 12, color: "var(--dim)", margin: "14px 0 0", lineHeight: 1.5 }}>
        Queried against our corpus of active US job postings on 2026-12-05. Full method and caveats in{" "}
        <Link href="/blog/ghost-jobs-what-we-measured/" style={{ color: "var(--accent)" }}>
          the ghost-jobs measurement
        </Link>
        .
      </p>
    </figure>
  );
}

// ── page ─────────────────────────────────────────────────────────────────────

export default function LinkedInEasyApplyHacksPage() {
  return (
    <BlogArticleLayout
      slug="linkedin-easy-apply-hacks"
      title="LinkedIn Hacks That Survive Contact With a Real ATS"
      subtitle="Most LinkedIn advice is about LinkedIn: the headline, the banner, the posting cadence. These eight hacks are about the moment that actually decides anything, which is what happens when you press Apply. Which path keeps your formatting, how to read a posting's real age, and how to tell a genuine reopening from a job that has been relisted eleven times."
    >
      <JsonLd data={FAQ_JSONLD} />

      <p style={{ margin: "0 0 14px" }}>
        There is a lot of LinkedIn advice and very little of it is about applying. That is strange, because the apply
        step is where the platform stops being a social network and starts being a thin layer over somebody&apos;s
        applicant tracking system, and the two behave completely differently.
      </p>

      <p style={{ margin: "0 0 14px" }}>
        We have tracked 1M+ job postings since June 2026, reading employers&apos; own job boards, which means we see
        the other side of that Apply button. Here is what that view suggests you should actually do.
      </p>

      <FactStrip />

      <TableOfContents
        items={[
          { id: "hacks", label: "The eight hacks" },
          { id: "not-hacks", label: "Three popular hacks we would skip" },
          { id: "caveats", label: "Where this comes from, and its limits" },
          { id: "faq", label: "FAQ" },
        ]}
      />

      <Section id="hacks" title="The eight hacks">
        <HackCard n={1} title="Check whether Apply stays on LinkedIn before you use it">
          <p style={{ margin: "0 0 8px" }}>
            Easy Apply comes in two kinds that look identical. Sometimes the application really is submitted inside
            LinkedIn, and then it is a real application and the convenience is a genuine win. Sometimes the button is a
            referral link that drops you on the employer&apos;s careers site, where the actual application happens.
          </p>
          <p style={{ margin: 0 }}>
            The tell is immediate: does a dialog open in place, or does a new tab open on another domain? If it is the
            second, go to the company&apos;s board yourself. It is the same application, and you get to control the
            resume file you upload rather than whatever LinkedIn has stored.
          </p>
        </HackCard>

        <HackCard n={2} title="Treat the posted date as unverified">
          <p style={{ margin: "0 0 8px" }}>
            <em>Posted 2 days ago</em> is not a fact, it is a field, and applicant tracking systems disagree about what
            it means. Some refresh it when an employer bumps the listing; others show the original creation date
            forever. Among postings in our corpus that first appeared in the last week,{" "}
            <strong>16% carried a date refreshed 30 or more days after we first saw the job</strong>.
          </p>
          <p style={{ margin: 0 }}>
            We have also watched one large employer re-date its entire board in a single day, which made hundreds of
            months-old listings read as new to everyone at once.
          </p>
        </HackCard>

        <HackCard n={3} title="Spend your best hour on the fresh third">
          <p style={{ margin: 0 }}>
            Of active US postings, <strong>33% first appeared in the last 30 days</strong> and{" "}
            <strong>27% have been open for 90 days or more</strong>. Both groups contain real jobs, so this is not a
            rule about what to skip. It is a rule about where the tailored application goes, because that is the
            expensive thing you have a limited supply of.
          </p>
        </HackCard>

        <HackCard n={4} title="Learn to recognise a relisted job">
          <p style={{ margin: "0 0 8px" }}>
            If the same title keeps reappearing at the same employer, you are probably looking at a cycle rather than a
            new opening. Among jobs we can see relisted twice or more, the median gap between reposts is{" "}
            <strong>21 days</strong>, and under 1% of the postings we can check have been relisted ten or more times.
          </p>
          <p style={{ margin: 0 }}>
            But read this the right way round. In hourly and seasonal work, relisting every three weeks is the signature
            of an employer who <em>is</em> hiring, repeatedly, because people leave. A relist is a reason to ask what
            kind of role it is, not an automatic reason to walk away.
          </p>
        </HackCard>

        <HackCard n={5} title="Read the title before the description">
          <p style={{ margin: 0 }}>
            <strong>Under 1% of active US postings</strong> in our corpus are not vacancies at all. Their titles say so:{" "}
            <em>talent community</em>, <em>general application</em>, <em>future opening</em>,{" "}
            <em>expression of interest</em>. They carry the same Apply button as a real job and they are a different
            product. Two seconds of reading saves the whole application.
          </p>
        </HackCard>

        <HackCard n={6} title="Write your headline in the words of the job you want next">
          <p style={{ margin: 0 }}>
            The headline is short, heavily weighted in search, and the single fastest field to change. Write it in the
            vocabulary the postings you want actually use rather than the title your employer happens to use
            internally. We measured which strings those are, by field, in{" "}
            <Link href="/blog/linkedin-profile-keywords-that-match/" style={{ color: "var(--accent)" }}>
              the keyword analysis
            </Link>
            .
          </p>
        </HackCard>

        <HackCard n={7} title="Cover the obvious spelling variant">
          <p style={{ margin: 0 }}>
            Employers write the same skill several ways, and exact-match search treats each one as a different thing.
            One skill in our corpus appears as <em>problem-solving</em>, <em>problem solving</em> and{" "}
            <em>problem-solving skills</em>, split roughly into thirds. Use two variants, in places where they read
            naturally. Repeating one phrase five times helps nothing.
          </p>
        </HackCard>

        <HackCard n={8} title="Do not let the applicant count make the decision">
          <p style={{ margin: 0 }}>
            For postings that redirect to a company site, LinkedIn&apos;s own Recruiter documentation states it keeps no
            record of who applied, and recruiters testing the counter report it increments on the click rather than on a
            finished application. So the number includes people who never submitted anything, before you even subtract
            everyone who does not meet the requirements.
          </p>
        </HackCard>
      </Section>

      <CTACard
        heading="Know whether you match before you spend the hour"
        body="Paste the posting and our scan pulls out its stated requirements, then shows which ones your resume actually evidences. It takes under a minute, which is the point: a long-open posting should cost you a minute, not an afternoon."
        href="/?view=analyze"
        cta="Scan my resume free"
      />

      <Section id="not-hacks" title="Three popular hacks we would skip">
        <ul style={{ margin: "0 0 4px", paddingLeft: 22, lineHeight: 1.8 }}>
          <li>
            <strong>Applying within ten minutes of a posting going up.</strong> The underlying claim needs the posted
            date to be reliable, and it is not. On boards that never refresh the date, a posting that says it went up
            today may be months old; on boards that do refresh it, today might mean somebody bumped it.
          </li>
          <li>
            <strong>Stuffing white text or hidden keywords.</strong> It survives a naive keyword scan and fails the
            human who opens the file, and the recruiter reading your resume is the person deciding. The usable version
            of this idea is to use the employer&apos;s own words, visibly, in a sentence that says what you did.
          </li>
          <li>
            <strong>Volume applying with an auto-apply tool.</strong> Employer survey data has long shown a large share
            of received resumes do not meet the stated requirements, and tools that fire hundreds of applications are
            what produce that pile. Being in it is not an advantage.
          </li>
        </ul>
      </Section>

      <Section id="caveats" title="Where this comes from, and its limits">
        <p style={{ margin: "0 0 12px" }}>
          The posting figures were queried against our production jobs corpus on <strong>2026-12-05</strong>, restricted
          to active US postings. We collect them by reading employers&apos; own applicant tracking systems rather than
          scraping aggregators, which is what lets us see when a posting appears, disappears and comes back.
        </p>
        <p style={{ margin: "0 0 12px" }}>
          <strong>We are not measuring LinkedIn.</strong> We have no view inside LinkedIn Recruiter, its index or its
          ranking. The claims above about the applicant counter come from LinkedIn&apos;s own published Recruiter
          documentation and from recruiters reporting their own tests, not from our data. The parts that are ours are
          the posting ages, the repost cadence and the talent-pool counts.
        </p>
        <p style={{ margin: "0 0 12px" }}>
          <strong>Open durations are lower bounds.</strong> Our records start on 2026-06-12, so a posting we call
          90 days old has been open at least that long and possibly far longer.
        </p>
        <p style={{ margin: "0 0 4px" }}>
          The longer version of the measurement, including why we refuse to turn these signals into a single ghost-job
          percentage, is in{" "}
          <Link href="/blog/ghost-jobs-what-we-measured/" style={{ color: "var(--accent)" }}>
            the ghost-jobs research
          </Link>
          . Our general rules about what we will and will not claim are on the{" "}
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
