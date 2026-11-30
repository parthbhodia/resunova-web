import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import BlogArticleLayout, {
  Section,
  List,
  TableOfContents,
  Figure,
  Callout,
  CTACard,
} from "@/components/blog/BlogArticleLayout";
import JsonLd from "@/components/seo/JsonLd";
import { blogPostCanonical, createBlogPostMetadata } from "@/lib/atsBlogPosts";

const SLUG = "smiling-in-job-interviews";
const CANONICAL = blogPostCanonical(SLUG);
const TITLE = "The Waiter and the Chef: Why Smiling Less Can Help Your Job Interview";

export const metadata = createBlogPostMetadata("smiling-in-job-interviews");

const TOC = [
  { id: "waiter-and-chef", label: "The waiter and the chef" },
  { id: "status", label: "High-status and low-status smiles" },
  { id: "research", label: "What the interview research says" },
  { id: "triggers", label: "Where the nervous smile sneaks in" },
  { id: "turn-the-tables", label: "Turning the tables" },
  { id: "practice", label: "A five-minute practice drill" },
  { id: "takeaways", label: "Key takeaways" },
  { id: "faq", label: "FAQ" },
  { id: "sources", label: "Sources" },
];

const FAQ = [
  {
    q: "Should I stop smiling in job interviews?",
    a: "No. In the Ruben, Hall and Schmid Mast study, applicants who smiled less in the middle of the interview did best, but never smiling did not win either. Smile warmly when you arrive and when you leave, and let the smiles in between come from real moments rather than nerves.",
  },
  {
    q: "What is a low-status smile?",
    a: "A smile that exists to manage how the other person feels about you: the quick grin after an answer you are unsure of, the smile that fills an awkward silence, the smile that softens a disagreement. It asks for reassurance. A high-status smile appears because something is actually funny or good, and it does not need anything back.",
  },
  {
    q: "Does this apply to sales and customer-facing roles?",
    a: "Less so. The same study found that job type changes how smiling is judged, with smiling counting against applicants most for jobs seen as serious. Roles built on visible warmth, like sales, hospitality, support and teaching, reward more of it. The nervous, approval-seeking smile still hurts everywhere.",
  },
];

function ExtLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" style={{ color: "var(--accent)" }}>
      {children}
    </a>
  );
}

function IntLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} style={{ color: "var(--accent)" }}>
      {children}
    </Link>
  );
}

const STROKE = { stroke: "var(--text)", strokeWidth: 2.5, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/* A simple line-drawn face. "grin" is the eager waiter, "calm" is the unbothered chef. */
function Face({ mood }: { mood: "grin" | "calm" }) {
  const grin = mood === "grin";
  return (
    <svg width="112" height="112" viewBox="0 0 100 100" aria-hidden style={{ display: "block", margin: "0 auto" }}>
      {grin ? null : (
        <path
          d="M30 36 C22 36 20 24 30 21 C31 12 44 10 50 16 C56 10 69 12 70 21 C80 24 78 36 70 36 Z"
          style={{ fill: "var(--surface)", ...STROKE }}
        />
      )}
      <circle cx="50" cy="60" r="27" style={{ fill: "var(--surface2)", ...STROKE }} />
      {grin ? (
        <>
          {/* Eyes glance sideways: reading the customer's face for a verdict. */}
          <circle cx="44" cy="54" r="2.8" style={{ fill: "var(--text)" }} />
          <circle cx="62" cy="54" r="2.8" style={{ fill: "var(--text)" }} />
          <path d="M36 46 Q41 42 46 45" style={{ fill: "none", ...STROKE }} />
          <path d="M57 45 Q62 42 67 46" style={{ fill: "none", ...STROKE }} />
          <path d="M37 65 Q50 81 63 65 Z" style={{ fill: "var(--surface)", ...STROKE }} />
          <path d="M77 46 Q80 52 77 55 Q74 52 77 46 Z" style={{ fill: "var(--accent)" }} />
          <path d="M40 90 L50 95 L40 100 Z M60 90 L50 95 L60 100 Z" style={{ fill: "var(--text)" }} />
        </>
      ) : (
        <>
          <path d="M39 56 L45 56" style={{ fill: "none", ...STROKE }} />
          <path d="M55 56 L61 56" style={{ fill: "none", ...STROKE }} />
          <path d="M42 71 Q50 74 58 71" style={{ fill: "none", ...STROKE }} />
        </>
      )}
    </svg>
  );
}

const card: CSSProperties = {
  border: "1px solid var(--border)",
  background: "var(--surface)",
  borderRadius: 14,
  padding: "20px 18px",
};

const twoUp: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
  gap: 14,
};

function WaiterChefFigure() {
  const panels = [
    {
      mood: "grin" as const,
      name: "The waiter",
      label: "Low status",
      line: "Smiles at every table, laughs a beat too long, checks in every few minutes.",
      forWhat: "The smile is for: the tip, the manager, avoiding a complaint.",
    },
    {
      mood: "calm" as const,
      name: "The chef",
      label: "High status",
      line: "Walks the room once, nods, goes back to the kitchen. Not cold. Just unbothered.",
      forWhat: "The smile is for: the moment a dish genuinely lands.",
    },
  ];
  return (
    <Figure caption="Same restaurant, two kinds of smile. One asks for a verdict, the other gives one.">
      <div style={twoUp}>
        {panels.map((p) => (
          <div key={p.name} style={{ ...card, textAlign: "center" }}>
            <Face mood={p.mood} />
            <p style={{ margin: "10px 0 2px", fontSize: 16, fontWeight: 700, color: "var(--text)" }}>{p.name}</p>
            <p
              style={{
                margin: "0 0 10px",
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: p.mood === "grin" ? "var(--muted)" : "var(--accent)",
              }}
            >
              {p.label}
            </p>
            <p style={{ margin: "0 0 10px", fontSize: 14, color: "var(--muted)", lineHeight: 1.55 }}>{p.line}</p>
            <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: "var(--text)", lineHeight: 1.5 }}>{p.forWhat}</p>
          </div>
        ))}
      </div>
    </Figure>
  );
}

function Step({ children, strong }: { children: ReactNode; strong?: boolean }) {
  return (
    <div
      style={{
        border: "1px solid var(--border)",
        background: strong ? "var(--accent-bg)" : "var(--surface2)",
        borderRadius: 10,
        padding: "9px 12px",
        fontSize: 14,
        color: "var(--text)",
        lineHeight: 1.45,
      }}
    >
      {children}
    </div>
  );
}

function Arrow() {
  return (
    <div aria-hidden style={{ textAlign: "center", color: "var(--dim)", fontSize: 14, lineHeight: 1, padding: "5px 0" }}>
      ↓
    </div>
  );
}

function SmileLoopFigure() {
  const loops = [
    {
      title: "Contingent smile",
      sub: "Low status: runs on their reaction",
      steps: ["You finish an answer", "You check their face", "You smile to ask: was that okay?", "You feel okay only if they react"],
      end: "↺ Repeats after every answer",
    },
    {
      title: "Independent smile",
      sub: "High status: runs on the moment",
      steps: ["You finish an answer", "You stop and let it land", "Something genuinely good happens", "You smile because it is good"],
      end: "✓ Ends there. Nothing to collect.",
    },
  ];
  return (
    <Figure caption="The difference is not how often you smile. It is what sets the smile off.">
      <div style={twoUp}>
        {loops.map((l, li) => (
          <div key={l.title} style={card}>
            <p style={{ margin: "0 0 2px", fontSize: 16, fontWeight: 700, color: "var(--text)" }}>{l.title}</p>
            <p style={{ margin: "0 0 14px", fontSize: 13, color: "var(--muted)" }}>{l.sub}</p>
            {l.steps.map((s, i) => (
              <div key={s}>
                {i > 0 ? <Arrow /> : null}
                <Step strong={li === 1 && i === l.steps.length - 1}>{s}</Step>
              </div>
            ))}
            <p
              style={{
                margin: "12px 0 0",
                fontSize: 13,
                fontWeight: 600,
                color: li === 0 ? "var(--red)" : "var(--green)",
              }}
            >
              {l.end}
            </p>
          </div>
        ))}
      </div>
    </Figure>
  );
}

function InterviewArcFigure() {
  const segments = [
    { label: "Start", note: "Warm, real smile", flex: 2, warm: true },
    { label: "Middle", note: "Relaxed, attentive face. Smiles only when something earns one.", flex: 6, warm: false },
    { label: "End", note: "Warm, real smile", flex: 2, warm: true },
  ];
  return (
    <Figure caption="The shape that rated best in Ruben, Hall and Schmid Mast (2015): warm at the bookends, calmer in the middle.">
      <div style={card}>
        <div style={{ position: "relative", display: "flex", gap: 4, height: 34 }}>
          {segments.map((s) => (
            <div
              key={s.label}
              style={{
                flex: s.flex,
                borderRadius: 8,
                background: s.warm ? "var(--accent)" : "var(--surface2)",
                border: s.warm ? "none" : "1px solid var(--border)",
              }}
            />
          ))}
          {/* Earned smiles: a few, at real moments, not on a timer. */}
          {[34, 61].map((left) => (
            <span
              key={left}
              aria-hidden
              style={{
                position: "absolute",
                left: `${left}%`,
                top: 9,
                width: 16,
                height: 16,
                borderRadius: 999,
                background: "var(--accent)",
                border: "3px solid var(--surface)",
              }}
            />
          ))}
        </div>
        <div style={{ display: "flex", gap: 4, marginTop: 10 }}>
          {segments.map((s) => (
            <div key={s.label} style={{ flex: s.flex, minWidth: 0 }}>
              <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: "var(--text)" }}>{s.label}</p>
              <p style={{ margin: "2px 0 0", fontSize: 12, color: "var(--muted)", lineHeight: 1.4 }}>{s.note}</p>
            </div>
          ))}
        </div>
        <p style={{ margin: "14px 0 0", fontSize: 12, color: "var(--muted)", display: "flex", alignItems: "center", gap: 8 }}>
          <span
            aria-hidden
            style={{ width: 12, height: 12, borderRadius: 999, background: "var(--accent)", flexShrink: 0 }}
          />
          An earned smile: a good question, a shared laugh, a problem you actually want to solve.
        </p>
      </div>
    </Figure>
  );
}

export default function SmilingInJobInterviewsPage() {
  return (
    <BlogArticleLayout
      slug={SLUG}
      title={TITLE}
      subtitle="Interview advice says smile. That is half right. A smile that asks for approval quietly lowers your status, and the research on hiring backs it up. Here is the difference, and how to flip it."
    >
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: FAQ.map((f) => ({
            "@type": "Question",
            name: f.q,
            acceptedAnswer: { "@type": "Answer", text: f.a },
          })),
          url: CANONICAL,
        }}
      />
      <TableOfContents items={TOC} />

      <p>
        Almost every list of interview tips says the same thing: smile, be warm, be likable. That advice is not wrong,
        but it is incomplete. The smile that helps you and the smile that quietly works against you can look identical
        in a photo. The difference is what the smile is <em>for</em>.
      </p>

      <Section title="The waiter and the chef" id="waiter-and-chef">
        <p>
          Picture a waiter on a busy night. They smile at every table, laugh a beat too long at a customer&apos;s joke,
          and stop by every few minutes to ask if everything is okay. The smile takes real effort, and it is working for
          something: the tip, a good word to the manager, avoiding a complaint. Watch closely and you can see it scanning
          your face. It is a smile that asks a question. <em>Are we good?</em>
        </p>
        <p>
          Now picture the chef who owns the place. They walk through the dining room once, nod at a regular, and head
          back to the kitchen. They are not rude. They are just not reading your face for a verdict, because they knew
          whether the food was good before you tasted it. And when they do stop at a table and break into a grin because
          someone loved the risotto, that grin lands harder than a hundred of the waiter&apos;s. It was not owed to
          anyone.
        </p>
        <WaiterChefFigure />
      </Section>

      <Section title="High-status and low-status smiles" id="status">
        <p>
          The clearest language for this comes from the theater. In <em>Impro</em> (1979), the drama teacher Keith
          Johnstone argued that nearly every human interaction carries a quiet negotiation over status, and that status
          is something you <strong>play</strong>, not something your job title hands you. A king can play low. A servant
          can play high. His actors learned to tip a scene with tiny moves: how still the head stays, how long eye
          contact holds, whether you rush to fill a silence, whether you smile to smooth things over.
        </p>
        <p>For job seekers, the useful version is simple:</p>
        <List
          items={[
            {
              text: (
                <>
                  <strong>A low-status smile is contingent.</strong> It appears in response to the other person, to
                  manage how they feel about you. It is a bid for approval.
                </>
              ),
            },
            {
              text: (
                <>
                  <strong>A high-status smile is independent.</strong> It appears because something is actually funny or
                  good. It does not need anything back.
                </>
              ),
            },
          ]}
        />
        <SmileLoopFigure />
      </Section>

      <Section title="What the interview research says" id="research">
        <p>
          This is not only theater lore. In 2015, Mollie Ruben, Judith Hall, and Marianne Schmid Mast studied when
          applicants smiled during job interviews. Hiring ratings were highest when applicants smiled{" "}
          <strong>less in the middle of the interview than at the start and the end</strong>. In a follow-up, observers
          watched the same clips while believing the applicants were up for different jobs, and smiling counted against
          applicants most for roles seen as serious. The researchers were careful on one point: less beat more, but
          never smiling did not win either.
        </p>
        <p>
          A separate line of work points the same way. Ze Wang and colleagues (2017) found that broader smiles make a
          person seem <strong>warmer but less competent</strong>, and that the competence penalty grows when the
          decision feels risky. A hire is a risky decision for the person making it. They want warmth, but mostly they
          are buying competence.
        </p>
        <InterviewArcFigure />
      </Section>

      <Section title="Where the nervous smile sneaks in" id="triggers">
        <p>The low-status smile has predictable triggers. Once you can name them, you can catch them:</p>
        <List
          items={[
            { text: <><strong>After an answer you are unsure of.</strong> The quick grin that asks, &quot;Was that okay?&quot;</> },
            { text: <><strong>During a silence.</strong> Smiling to fill the gap instead of letting the interviewer think.</> },
            { text: <><strong>When you push back.</strong> Smiling to soften a disagreement until it sounds like you do not mean it.</> },
            { text: <><strong>On a hard question.</strong> The apologetic smile about a gap, a layoff, or a failure, which tells them you are ashamed of it.</> },
            { text: <><strong>At your own joke.</strong> Laughing before they do, to signal it was a joke.</> },
          ]}
        />
        <p>
          One of these is harmless. A whole interview of them adds up to a picture: this person&apos;s sense of how they
          are doing comes from my face. That is not the colleague anyone hands a hard project to.
        </p>
      </Section>

      <Section title="Turning the tables" id="turn-the-tables">
        <p>
          Here is the reframe that makes this easy instead of effortful. An interview is not a one-way audition. You are
          also deciding whether this team, this manager, and this problem are worth years of your life. You have not
          decided yet. Let your face say so, honestly.
        </p>
        <List
          items={[
            { text: <><strong>Open warm.</strong> Greet them with a real smile. The research says the bookends are where it helps.</> },
            { text: <><strong>Settle into calm.</strong> A relaxed face while you listen reads as composed, not cold. Nod, hold eye contact, think before you answer.</> },
            { text: <><strong>Let the pause sit.</strong> When you finish an answer, stop. Do not smile to ask how it went.</> },
            { text: <><strong>Save the real smile for real moments.</strong> A sharp question, a problem you genuinely want, a shared laugh. Those smiles carry information because they were not automatic.</> },
            { text: <><strong>Close warm.</strong> Thank them and mean it.</> },
          ]}
        />
        <p>
          Something shifts when you do this. Your approval stops being free, so it starts being worth something. Good
          interviewers notice when a candidate is evaluating them back, and they often start selling: describing the team
          in more detail, asking what would make you excited to join. That is the table turning. You did not play a
          trick. You stopped performing.
        </p>
        <p>
          Robert Greene makes a sharper version of this point in <em>The 48 Laws of Power</em>: what is offered
          constantly loses its value. You do not need anything that calculated. Warmth that responds to the conversation
          is simply more believable than warmth on a loop.
        </p>
        <Callout kind="warn" title="When this does not apply">
          Customer-facing roles like sales, hospitality, support, and teaching often hire for visible warmth, and the
          research above found job type changes the effect. Norms around smiling also differ across cultures, and
          expectations about expressed warmth are not applied evenly to everyone. Read the room. The goal is to drop the
          nervous smile, not to stop smiling.
        </Callout>
      </Section>

      <Section title="A five-minute practice drill" id="practice">
        <p>
          Record yourself answering two questions on your phone: &quot;Tell me about yourself&quot; and &quot;Tell me
          about a time something went wrong.&quot; Watch it back on mute. Every time you smile, ask one question:
          <strong> was it responding to something, or asking for something?</strong> Most people find their asking
          smiles cluster in the second answer. That is the one to rehearse until your face can stay calm through it.
        </p>
        <Callout kind="tip" title="Rehearse against the real job">
          Practice questions land better when they come from the role you are actually chasing. Resunova&apos;s{" "}
          <IntLink href="/interview-prep/">interview prep</IntLink> builds questions from your résumé and the job
          posting, so you can drill the hard ones before the room.
        </Callout>
      </Section>

      <Section title="Key takeaways" id="takeaways">
        <List
          items={[
            { text: <><strong>Smiling is not the problem. Asking with your smile is.</strong> Low-status smiles chase approval. High-status smiles respond to real moments.</> },
            { text: <><strong>Warm bookends, calm middle.</strong> That is the pattern hiring ratings favored in the research.</> },
            { text: <><strong>You are evaluating them too.</strong> Act like it, and your warmth becomes something they want to earn.</> },
          ]}
        />
      </Section>

      <Section title="FAQ" id="faq">
        {FAQ.map((f) => (
          <div key={f.q} style={{ marginBottom: 18 }}>
            <h3 style={{ fontSize: 16, fontWeight: 700, color: "var(--text)", margin: "0 0 6px" }}>{f.q}</h3>
            <p style={{ margin: 0 }}>{f.a}</p>
          </div>
        ))}
      </Section>

      <Section title="Sources and caveats" id="sources">
        <p>
          The interview findings come from lab studies of mock interviews and rated video clips, not a single real
          hiring pipeline, so treat them as a direction rather than a rule. The waiter and chef are illustrations, not
          data. <em>Impro</em> and <em>The 48 Laws of Power</em> are cited for their ideas, not as research.
        </p>
        <ul style={{ margin: "12px 0 0", paddingLeft: 22, display: "flex", flexDirection: "column", gap: 8 }}>
          <li style={{ fontSize: 14 }}>
            <ExtLink href="https://serval.unil.ch/notice/serval:BIB_CDA60F4CC362">
              Ruben, Hall &amp; Schmid Mast (2015), Smiling in a job interview: When less is more. The Journal of Social
              Psychology 155(2)
            </ExtLink>
          </li>
          <li style={{ fontSize: 14 }}>
            <ExtLink href="https://doi.org/10.1093/jcr/ucw062">
              Wang, Mao, Li &amp; Liu (2017), Smile Big or Not? Effects of Smile Intensity on Perceptions of Warmth and
              Competence. Journal of Consumer Research 43(5)
            </ExtLink>
          </li>
          <li style={{ fontSize: 14 }}>Keith Johnstone (1979), Impro: Improvisation and the Theatre</li>
          <li style={{ fontSize: 14 }}>Robert Greene (1998), The 48 Laws of Power</li>
        </ul>
      </Section>

      <CTACard
        heading="Walk in prepared, not performing"
        body="With a free account, practice the questions this specific job is likely to ask, built from your résumé and the posting. Start free, upgrade anytime."
        href="/interview-prep/"
        cta="Start interview prep"
      />
    </BlogArticleLayout>
  );
}
