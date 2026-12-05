import Link from "next/link";
import BlogArticleLayout, { Section, TableOfContents, CTACard } from "@/components/blog/BlogArticleLayout";
import JsonLd from "@/components/seo/JsonLd";
import { createBlogPostMetadata } from "@/lib/atsBlogPosts";

export const metadata = createBlogPostMetadata("linkedin-profile-keywords-that-match");

const FAQ_JSONLD = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: [
    {
      "@type": "Question",
      name: "What keywords should I put on my LinkedIn profile?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "The exact strings the postings you want actually use, spelled the way they spell them. Recruiter search matches text, not meaning, so a profile saying problem solving does not match a search for problem-solving. Across our corpus of live US job postings, that one skill appears under three different spellings in 7,935 postings: problem-solving in 2,973, problem solving in 2,563, and problem-solving skills in 2,399. Each of those is a separate search.",
      },
    },
    {
      "@type": "Question",
      name: "Are technical skills the most in-demand skills on job postings?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Not across the whole market. In our corpus the single most frequently named skill is customer service, appearing in 7,431 postings, ahead of Excel at 4,789 and Python at 4,692. Technical skills dominate inside technical role families, where Python leads software postings at 3,576, but a profile written only for a technology keyword list is invisible to most of the market.",
      },
    },
    {
      "@type": "Question",
      name: "Is the skill listed as required or preferred?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Far more often required than most applicants assume. Of postings naming customer service, 91% list it as a requirement rather than a nice-to-have. Even the most negotiable-looking major software skills sit high: Kubernetes is required in 78% of postings that name it, and AWS in 79%. The preferred column is much thinner in practice than job-search advice suggests.",
      },
    },
    {
      "@type": "Question",
      name: "Should I put a skills list in my LinkedIn About section?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "A bare keyword list is weak on both sides. It can be matched by a recruiter search, but a human reading it learns nothing about whether you can do the work, and a list of nouns with no outcome attached is the clearest signal of a profile written for software rather than for a reader. Naming the skill inside a sentence that states what you did with it satisfies the search and survives the read.",
      },
    },
  ],
};

// ── data ─────────────────────────────────────────────────────────────────────
// Skill-frequency figures queried live against the Resunova production jobs
// corpus on 2026-12-05. Counts are the number of active US postings in which
// our extraction named that skill, with the share of those postings that listed
// it as a requirement rather than a preference.

const VARIANTS = [
  { label: "problem-solving", n: 2973 },
  { label: "problem solving", n: 2563 },
  { label: "problem-solving skills", n: 2399 },
];
const VARIANT_TOTAL = "7,935";

const TOP_OVERALL = [
  { skill: "customer service", n: "7,431", req: 91 },
  { skill: "Excel", n: "4,789", req: 87 },
  { skill: "Python", n: "4,692", req: 78 },
  { skill: "organizational skills", n: "4,169", req: 90 },
  { skill: "inventory", n: "3,911", req: 99 },
  { skill: "project management", n: "3,324", req: 85 },
  { skill: "troubleshooting", n: "3,297", req: 95 },
];

const BY_FAMILY: { family: string; rows: { skill: string; n: string; req: number }[] }[] = [
  {
    family: "Software",
    rows: [
      { skill: "Python", n: "3,576", req: 81 },
      { skill: "AWS", n: "1,597", req: 79 },
      { skill: "Java", n: "1,459", req: 84 },
      { skill: "Kubernetes", n: "1,082", req: 78 },
      { skill: "TypeScript", n: "902", req: 84 },
    ],
  },
  {
    family: "Sales",
    rows: [
      { skill: "business development", n: "1,028", req: 94 },
      { skill: "Salesforce", n: "997", req: 82 },
      { skill: "forecasting", n: "712", req: 97 },
      { skill: "prospecting", n: "632", req: 97 },
      { skill: "CRM", n: "399", req: 88 },
    ],
  },
  {
    family: "Marketing",
    rows: [
      { skill: "project management", n: "296", req: 90 },
      { skill: "digital marketing", n: "224", req: 91 },
      { skill: "SEO", n: "204", req: 91 },
      { skill: "marketing campaigns", n: "187", req: 97 },
      { skill: "paid media", n: "151", req: 95 },
    ],
  },
  {
    family: "Healthcare",
    rows: [
      { skill: "customer service", n: "1,152", req: 91 },
      { skill: "Excel", n: "705", req: 89 },
      { skill: "inventory", n: "630", req: 99 },
      { skill: "RN", n: "428", req: 94 },
      { skill: "SOPs", n: "393", req: 98 },
    ],
  },
];

function ChartCard({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <figure style={{ margin: "18px 0 6px", border: "1px solid var(--border)", borderRadius: 14, background: "var(--surface)", padding: "18px 20px" }}>
      <figcaption style={{ fontSize: 14, fontWeight: 700, color: "var(--text)", marginBottom: 14 }}>{title}</figcaption>
      <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>{children}</div>
      {note && <p style={{ fontSize: 12, color: "var(--dim)", margin: "12px 0 0", lineHeight: 1.5 }}>{note}</p>}
    </figure>
  );
}

function VariantChart() {
  const max = VARIANTS[0].n;
  return (
    <ChartCard
      title="One skill, three spellings, three separate searches"
      note={`Active US postings naming each exact string, queried 2026-12-05. These are the same skill. A recruiter who searches one spelling does not see candidates who wrote another, and neither does a keyword filter inside an applicant tracking system.`}
    >
      {VARIANTS.map((row) => (
        <div key={row.label} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 110px 70px", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 13, color: "var(--text)", fontWeight: 600, fontFamily: "var(--font-mono, ui-monospace), monospace" }}>
            &ldquo;{row.label}&rdquo;
          </span>
          <div style={{ height: 10, borderRadius: 5, background: "var(--surface2)", overflow: "hidden" }}>
            <div style={{ height: "100%", width: `${(100 * row.n) / max}%`, borderRadius: 5, background: "var(--accent)" }} />
          </div>
          <span style={{ fontSize: 13, color: "var(--muted)", textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
            {row.n.toLocaleString("en-US")}
          </span>
        </div>
      ))}
    </ChartCard>
  );
}

function SkillTable({ title, rows, note }: { title: string; rows: { skill: string; n: string; req: number }[]; note: string }) {
  return (
    <figure style={{ margin: "18px 0 6px", border: "1px solid var(--border)", borderRadius: 14, background: "var(--surface)", padding: "18px 20px", overflowX: "auto" }}>
      <figcaption style={{ fontSize: 14, fontWeight: 700, color: "var(--text)", marginBottom: 14 }}>{title}</figcaption>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, minWidth: 380 }}>
        <thead>
          <tr>
            {["Skill as written", "Postings naming it", "Listed as required"].map((h, i) => (
              <th key={h} style={{ textAlign: i === 0 ? "left" : "right", padding: "0 0 8px", color: "var(--dim)", fontSize: 12, fontWeight: 700, borderBottom: "1px solid var(--border)" }}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.skill}>
              <td style={{ padding: "9px 0", color: "var(--text)", fontWeight: 600, borderBottom: "1px solid var(--border)" }}>{row.skill}</td>
              <td style={{ padding: "9px 0", textAlign: "right", color: "var(--muted)", fontVariantNumeric: "tabular-nums", borderBottom: "1px solid var(--border)" }}>{row.n}</td>
              <td style={{ padding: "9px 0", textAlign: "right", color: "var(--muted)", fontVariantNumeric: "tabular-nums", borderBottom: "1px solid var(--border)" }}>{row.req}%</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p style={{ fontSize: 12, color: "var(--dim)", margin: "12px 0 0", lineHeight: 1.5 }}>{note}</p>
    </figure>
  );
}

// ── page ─────────────────────────────────────────────────────────────────────

export default function LinkedInKeywordsPage() {
  return (
    <BlogArticleLayout
      slug="linkedin-profile-keywords-that-match"
      title="LinkedIn Keyword Hacks That Match How Recruiters Actually Search"
      subtitle="Recruiter search matches strings, not meaning. That single fact explains most of what people call LinkedIn optimization, and it has a consequence nobody mentions: the same skill is written several different ways by different employers, and every spelling is a separate search. Here is what live job postings actually name, how often they call it required, and how to write a profile that the search finds and a human still respects."
    >
      <JsonLd data={FAQ_JSONLD} />

      <p style={{ margin: "0 0 14px" }}>
        Almost every LinkedIn tip you have read is a guess about a black box. Nobody outside LinkedIn can see how
        Recruiter ranks people. So instead of guessing at the ranker, we measured the other end of the pipe: the words
        employers actually write in their job postings, which is what recruiters paste into search boxes and what
        keyword filters match against.
      </p>

      <p style={{ margin: "0 0 14px" }}>
        We read employers&apos; own job boards every day. The first thing that falls out of the data is not a tip. It is
        a flaw in how all of this works.
      </p>

      <TableOfContents
        items={[
          { id: "three-spellings", label: "One skill, three spellings" },
          { id: "not-technical", label: "The top skill is not a technology" },
          { id: "required", label: "Preferred is rarer than you think" },
          { id: "by-family", label: "What your field actually names" },
          { id: "unsearchable", label: "The skills no search can find" },
          { id: "hacks", label: "Seven hacks that follow from this" },
          { id: "methodology", label: "Methodology and honest caveats" },
          { id: "faq", label: "FAQ" },
        ]}
      />

      <Section id="three-spellings" title="One skill, three spellings, 7,935 postings">
        <p style={{ margin: "0 0 12px" }}>
          Employers do not agree on how to write a skill. The clearest example in our corpus is the most ordinary skill
          imaginable, and it is split three ways:
        </p>
        <VariantChart />
        <p style={{ margin: "12px 0 12px" }}>
          That is <strong>{VARIANT_TOTAL} postings</strong> naming one capability, under three strings that no exact-match
          search treats as equivalent. Write <em>problem solving</em> and you are invisible to a filter looking for{" "}
          <em>problem-solving</em>. The hyphen decides.
        </p>
        <p style={{ margin: "0 0 4px" }}>
          This is not a quirk of one phrase. It is the normal state of a field where thousands of employers write
          requirements independently, in their own house style, with no shared vocabulary. The practical move is
          unglamorous: when a skill has an obvious variant, use both somewhere in your profile, in places where it reads
          naturally. One in your headline or a role bullet, the other in your Skills section.
        </p>
      </Section>

      <Section id="not-technical" title="The most in-demand skill in the whole market is not a technology">
        <p style={{ margin: "0 0 12px" }}>
          If you read technology job-search advice all day you would conclude the market runs on Python. Across all
          active US postings, it does not:
        </p>
        <SkillTable
          title="Most frequently named skills across all active US postings"
          rows={TOP_OVERALL}
          note="Postings in which our extraction named that skill, queried 2026-12-05. These are counts of postings, not of job openings weighted by headcount, and they cover the whole market rather than one field."
        />
        <p style={{ margin: "12px 0 4px" }}>
          <strong>Customer service appears in 7,431 postings, well ahead of Python at 4,692.</strong> Excel beats Python
          too. If your profile is written entirely in the vocabulary of one technical specialism, it is matching a
          narrow slice of a market whose largest single demand is something you probably do every day and never
          mentioned.
        </p>
      </Section>

      <Section id="required" title="Preferred is rarer than the advice implies">
        <p style={{ margin: "0 0 12px" }}>
          There is a comfortable piece of folk wisdom that most listed skills are wishlist items, so you should apply
          regardless. The wishlist is thinner than that. Look at the right-hand column above: of postings naming
          customer service, <strong>91% list it as a requirement</strong> rather than a preference. Inventory is at 99%.
          Troubleshooting is at 95%.
        </p>
        <p style={{ margin: "0 0 4px" }}>
          Even the skills that feel most negotiable are not. Among software postings, the two most plausible
          nice-to-haves in the modern stack are the ones employers mark required least often, and they still sit at{" "}
          <strong>Kubernetes 78%</strong> and <strong>AWS 79%</strong>. Four in five. Apply anyway when the rest fits,
          but do not treat a listed skill as decoration, and do not leave one off your profile on the theory that it was
          optional.
        </p>
      </Section>

      <Section id="by-family" title="What your field actually names">
        <p style={{ margin: "0 0 12px" }}>
          Market-wide counts are the wrong unit for writing your own profile. Here are the leaders inside four role
          families, with how often each is a hard requirement:
        </p>
        {BY_FAMILY.map((group) => (
          <SkillTable
            key={group.family}
            title={`${group.family}: most named skills`}
            rows={group.rows}
            note={`Active US postings classified into the ${group.family.toLowerCase()} role family, queried 2026-12-05.`}
          />
        ))}
        <p style={{ margin: "14px 0 4px" }}>
          Two things are worth noticing. Sales is dominated by process words rather than tools: business development,
          forecasting and prospecting all outrank most software in their own family, and forecasting and prospecting are
          required in 97% of the postings that name them. And healthcare&apos;s top skill is customer service, which is
          to say the same phrase that leads the entire market also leads a licensed clinical field.
        </p>
      </Section>

      <Section id="unsearchable" title="The skills no keyword search can find">
        <p style={{ margin: "0 0 12px" }}>
          Some skill names break search outright. <strong>C++</strong> and <strong>R</strong> are in our corpus at
          meaningful volume, and neither can be matched reliably as a word: punctuation is usually stripped before
          matching, and a single letter matches everything or nothing depending on the implementation.
        </p>
        <p style={{ margin: "0 0 4px" }}>
          You cannot fix a search engine from your profile, but you can give it more than one handle. Write the skill as
          the employer writes it <em>and</em> in a longer form that survives tokenizing: not just{" "}
          <em>R</em> but <em>statistical modelling in R</em>; not just <em>C++</em> but a bullet that names the systems
          you built with it. That is also the version a human wants to read, which is the recurring theme here.
        </p>
      </Section>

      <CTACard
        heading="See which of a posting's requirements your resume actually evidences"
        body="Paste a job posting and our scan extracts its stated requirements, then shows you which ones your resume supports, which it only mentions, and which are missing. The same strings that drive a recruiter search drive the match."
        href="/?view=analyze"
        cta="Scan my resume free"
      />

      <Section id="hacks" title="Seven hacks that follow from the data">
        <ol style={{ margin: "0 0 4px", paddingLeft: 22, lineHeight: 1.8 }}>
          <li>
            <strong>Copy the posting&apos;s exact spelling.</strong> Not a synonym, not your preferred term. If three
            postings you want all write <em>paid media</em>, your profile should contain the string{" "}
            <em>paid media</em>.
          </li>
          <li>
            <strong>Cover the obvious variant once.</strong> Hyphenated and unhyphenated, singular and plural, acronym
            and expansion. Two placements is enough; stuffing the same phrase five times helps nothing and reads badly.
          </li>
          <li>
            <strong>Put the market-wide words back in.</strong> If you do customer-facing work, the phrase{" "}
            <em>customer service</em> is the single highest-frequency skill in the market and it is probably missing
            from your profile because it felt too obvious to mention.
          </li>
          <li>
            <strong>Name the skill inside a sentence with an outcome.</strong> A Skills list gets you matched; a bullet
            that says what you did with the skill gets you replied to. You need both, and only one of them can do the
            second job.
          </li>
          <li>
            <strong>Give short and punctuated skill names a long form too</strong>, so a tokenizer that drops{" "}
            <em>C++</em> still finds <em>systems programming</em> nearby.
          </li>
          <li>
            <strong>Write your headline in the words of the job you want next</strong>, not the title your current
            employer happens to use internally. The headline is heavily weighted in search and it is the one field you
            can change in ten seconds.
          </li>
          <li>
            <strong>Stop treating listed skills as optional.</strong> Across every family we measured, the required
            share sits between 78% and 99%. If you have the skill, say it in the employer&apos;s own words.
          </li>
        </ol>
      </Section>

      <Section id="methodology" title="Methodology and honest caveats">
        <p style={{ margin: "0 0 12px" }}>
          Every figure here was queried against our production jobs corpus on <strong>2026-12-05</strong>, restricted to
          active postings in the United States. Counts are the number of postings in which our extraction named a
          skill, together with the share of those postings that listed it as a requirement rather than a preference.
        </p>
        <p style={{ margin: "0 0 12px" }}>
          <strong>We are measuring job postings, not LinkedIn.</strong> This is the most important caveat on the page.
          Our corpus is employers&apos; own applicant tracking systems. We cannot see inside LinkedIn Recruiter, we do
          not know how it ranks anyone, and nothing here is a measurement of LinkedIn&apos;s index. The link between the
          two is behavioural rather than measured: the words employers write in a posting are the words recruiters
          search with and the words keyword filters match. That is a reasonable inference, and it is still an inference.
        </p>
        <p style={{ margin: "0 0 12px" }}>
          <strong>Exact-match search is an assumption, not a fact about every system.</strong> Some search tools do
          stem, lemmatize or expand synonyms, and when they do, the hyphen problem goes away for that tool. The variant
          finding matters because you do not know which tool is reading you, and covering both spellings costs nothing.
        </p>
        <p style={{ margin: "0 0 12px" }}>
          <strong>Skill names come from automated extraction</strong>, so the variants above partly reflect how
          employers write and partly reflect that we record what they wrote rather than normalizing it. That is
          deliberate: normalizing <em>problem solving</em> and <em>problem-solving</em> into one row would have hidden
          the finding.
        </p>
        <p style={{ margin: "0 0 12px" }}>
          <strong>Counts are postings, not openings.</strong> One posting can represent many headcount, and large
          employers post more often, so these are measures of how often a skill is asked for in writing rather than of
          how many jobs exist.
        </p>
        <p style={{ margin: "0 0 4px" }}>
          More about how the corpus is collected, and what we will and will not claim from it, is on our{" "}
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
