"use client";

/**
 * Extension marketing page.
 *
 * Lives in `components/` rather than the route file because it uses MUI, and
 * main's convention is that route files stay thin: `/pricing` is the worked
 * example, where `app/pricing/page.tsx` carries metadata and nothing else.
 *
 * Layout is page-scoped CSS (`ext-*`), not `sx`: per DESIGN.md §3 the split is
 * "if it is a control, it is MUI; if it is a canvas, it is CSS". The buttons are
 * controls, so they are MUI. Everything else here is canvas.
 *
 * Motion (DESIGN.md §3): CSS on the Material scale, no animation library. The
 * page renders complete without JavaScript, so crawlers and no-JS visitors see
 * every word. `useExtensionMotion` adds `ext-motion` to the root after
 * hydration, and only then do entrances start hidden, the hero form fill
 * itself, and the hero layers move with scroll and the pointer. Under
 * `prefers-reduced-motion` the class is never added, so there is nothing to
 * shorten: the entrances do not exist.
 *
 * The hero form and the small feature pictures are ILLUSTRATIONS, built from
 * markup, with a made-up company and profile (the same ones the Web Store
 * screenshots use). The page says so under the hero.
 */

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { JOBS_ENTRY_HREF } from "@/lib/featureFlags";
import Button from "@mui/material/Button";
import MuiThemeRegistry from "@/components/mui/MuiThemeRegistry";
import { LogoFull, LogoMark } from "@/components/BrandLogo";
import {
  CHROME_STORE_URL,
  CONTROL_POINTS,
  FAQ_ITEMS,
  FEATURES,
  HOW_IT_WORKS,
  REQUIREMENTS,
  SUPPORTED_ATS,
} from "@/lib/extensionContent";

function InstallButton({ variant }: { variant: "primary" | "ghost" }) {
  return (
    <Button
      component="a"
      href={CHROME_STORE_URL}
      target="_blank"
      rel="noopener noreferrer"
      variant={variant === "primary" ? "contained" : "outlined"}
      disableElevation
      size="large"
    >
      Add to Chrome
    </Button>
  );
}

/** Index-driven stagger without inline style objects at every call site. */
const at = (i: number) => ({ "--i": i }) as CSSProperties;

/**
 * Turns the page's motion on after hydration, and only when the visitor has
 * not asked for less of it. Exported for the test, which checks both answers.
 */
export function useExtensionMotion(rootRef: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    if (typeof window.matchMedia !== "function" || typeof window.IntersectionObserver !== "function") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    root.classList.add("ext-motion");

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.classList.add("is-in");
          io.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );
    root.querySelectorAll("[data-reveal]").forEach((el) => io.observe(el));

    // Scroll depth for the hero layers. One write per frame, capped so the
    // layers stop drifting once the hero is off screen.
    const hero = root.querySelector<HTMLElement>(".ext-hero");
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        hero?.style.setProperty("--sy", String(Math.min(window.scrollY, 900)));
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });

    // A small tilt toward the pointer, on mouse and trackpad only.
    const stage = root.querySelector<HTMLElement>(".ext-stage");
    const fine = window.matchMedia("(pointer: fine)").matches;
    const onMove = (ev: PointerEvent) => {
      if (!stage) return;
      const r = stage.getBoundingClientRect();
      const x = (ev.clientX - r.left) / r.width - 0.5;
      const y = (ev.clientY - r.top) / r.height - 0.5;
      stage.style.setProperty("--ry", `${(x * 8).toFixed(2)}deg`);
      stage.style.setProperty("--rx", `${(-y * 6).toFixed(2)}deg`);
    };
    const onLeave = () => {
      stage?.style.setProperty("--ry", "0deg");
      stage?.style.setProperty("--rx", "0deg");
    };
    if (fine && stage) {
      stage.addEventListener("pointermove", onMove);
      stage.addEventListener("pointerleave", onLeave);
    }

    return () => {
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
      stage?.removeEventListener("pointermove", onMove);
      stage?.removeEventListener("pointerleave", onLeave);
      root.classList.remove("ext-motion");
    };
  }, [rootRef]);
}

// ── Illustrations ───────────────────────────────────────────────────────────

function Tick() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Spark() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 2l2.2 6.6L21 11l-6.8 2.4L12 20l-2.2-6.6L3 11l6.8-2.4z" fill="currentColor" />
    </svg>
  );
}

/** One field of the made-up application in the hero. */
function FormRow({ label, value, i }: { label: string; value: string; i: number }) {
  return (
    <div className="ext-frow">
      <span className="ext-flabel">{label}</span>
      <span className="ext-field" style={at(i)}>
        <span className="ext-fill">{value}</span>
      </span>
    </div>
  );
}

function HeroStage() {
  return (
    <div
      className="ext-stage"
      role="img"
      aria-label="Illustration: the extension filling a job application for a made-up company, with the Resunova panel listing what it filled."
    >
      <div className="ext-stage-inner" aria-hidden="true">
        <div className="ext-browser ext-layer" data-depth="1">
          <div className="ext-browser-bar">
            <i />
            <i />
            <i />
            <span>careers.northwind-labs.example/apply</span>
          </div>
          <div className="ext-form">
            <p className="ext-form-kicker">Northwind Labs</p>
            <p className="ext-form-title">Product Designer</p>
            <div className="ext-frow-pair">
              <FormRow label="First name" value="Ada" i={0} />
              <FormRow label="Last name" value="Lovelace" i={1} />
            </div>
            <FormRow label="Email" value="ada@example.com" i={2} />
            <FormRow label="Phone" value="(410) 555-0134" i={3} />
            <div className="ext-frow">
              <span className="ext-flabel">Résumé</span>
              <span className="ext-field ext-file" style={at(4)}>
                <span className="ext-fill">Ada_Lovelace_Resume.pdf</span>
              </span>
            </div>
            <div className="ext-frow">
              <span className="ext-flabel">Are you authorized to work in the US?</span>
              <span className="ext-yesno">
                <span className="ext-pick" style={at(5)}>Yes</span>
                <span>No</span>
              </span>
            </div>
            <div className="ext-frow">
              <span className="ext-flabel-row">
                <span className="ext-flabel">Why Northwind?</span>
                <span className="ext-chip">
                  <Spark /> Draft with AI
                </span>
              </span>
              <span className="ext-field ext-area" style={at(6)}>
                <span className="ext-fill ext-fill-wrap">
                  I have spent four years designing tools people use every day, and your work on
                  field research is the kind I want to do next.
                </span>
              </span>
            </div>
            <span className="ext-form-submit">Submit application</span>
          </div>
        </div>

        <div className="ext-panel ext-layer" data-depth="2">
          <div className="ext-panel-head">
            <LogoMark size={18} />
            <b>Resunova</b>
            <span className="ext-panel-undo">Undo</span>
          </div>
          <p className="ext-panel-big">
            <Tick /> Filled 7 fields
          </p>
          <p className="ext-panel-sub">Needs your answer</p>
          <p className="ext-panel-need">Salary expectations</p>
        </div>
      </div>
    </div>
  );
}

/** A small picture of each benefit, drawn from what the extension really shows. */
function FeatureVisual({ id }: { id: string }): ReactNode {
  switch (id) {
    case "answers":
      return (
        <div className="ext-vis ext-vis-answers">
          {[
            ["Are you authorized to work in the US?", "Yes"],
            ["Will you need visa sponsorship?", "No"],
            ["Where do you live?", "Baltimore, MD"],
          ].map(([q, a], i) => (
            <div className="ext-qa" key={q} style={at(i)}>
              <span>{q}</span>
              <b>
                <Tick /> {a}
              </b>
            </div>
          ))}
          <div className="ext-qa ext-qa-need" style={at(3)}>
            <span>Desired salary</span>
            <b>Needs your answer</b>
          </div>
        </div>
      );
    case "draft":
      return (
        <div className="ext-vis ext-vis-draft">
          <p className="ext-vis-q">Why do you want to work here?</p>
          <div className="ext-vis-box">
            Your team ships research tools that designers actually open every morning. I built the
            same kind of tool at my last job, and I want to keep doing it where the users are this
            close to the work.
          </div>
          <div className="ext-vis-row">
            <span className="ext-vis-btn">
              <Spark /> Draft with AI
            </span>
            <span className="ext-vis-note">1 sentence removed: not in your profile</span>
          </div>
        </div>
      );
    case "learns":
      return (
        <div className="ext-vis ext-vis-learns">
          <p className="ext-vis-q">Remembered answers</p>
          {[
            ["Are you willing to relocate?", "Yes"],
            ["How did you hear about us?", "LinkedIn"],
            ["Notice period", "Two weeks"],
          ].map(([q, a], i) => (
            <div className="ext-mem" key={q} style={at(i)}>
              <span>
                {q}
                <b>{a}</b>
              </span>
              <i aria-hidden="true">×</i>
            </div>
          ))}
          <p className="ext-vis-foot">Kept in this browser only</p>
        </div>
      );
    case "referral":
      return (
        <div className="ext-vis ext-vis-referral">
          <p className="ext-vis-q">Message to Priya Raman</p>
          <div className="ext-vis-box">
            Hi Priya, I noticed Northwind Labs is hiring a Product Designer. Given my background in{" "}
            <mark>user research</mark> and <mark>design systems</mark>, would you be open to referring
            me?
          </div>
          <div className="ext-vis-row">
            <span className="ext-vis-btn">Copy message</span>
            <span className="ext-vis-note">You send it yourself</span>
          </div>
        </div>
      );
    case "tracker":
      return (
        <div className="ext-vis ext-vis-tracker">
          {[
            ["Northwind Labs", "Product Designer", "Applied"],
            ["Brightline Health", "UX Researcher", "Applied"],
            ["Calder & Finch", "Design Lead", "Saved"],
          ].map(([co, role, st], i) => (
            <div className="ext-trk" key={co} style={at(i)}>
              <span className="ext-trk-logo">{co[0]}</span>
              <span className="ext-trk-text">
                <b>{co}</b>
                {role}
              </span>
              <span className={st === "Applied" ? "ext-trk-st is-applied" : "ext-trk-st"}>{st}</span>
            </div>
          ))}
        </div>
      );
    default:
      return null;
  }
}

export default function ExtensionPage() {
  const rootRef = useRef<HTMLDivElement>(null);
  useExtensionMotion(rootRef);

  return (
    <MuiThemeRegistry>
      <div className="ext-root" ref={rootRef}>
        <header className="ext-header">
          <Link href="/" style={{ textDecoration: "none" }} aria-label="Resunova home">
            <LogoFull markSize={26} textColor="var(--text)" />
          </Link>
          <Link href="/" className="ext-back">
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <path d="M9 11L5 7l4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Back to home
          </Link>
        </header>

        <main>
          {/* ── Hero ─────────────────────────────────────────────────────── */}
          <section className="ext-hero">
            <div className="ext-mesh" aria-hidden="true" />
            <div className="ext-hero-grid">
              <div className="ext-hero-copy">
                <h1 className="ext-h1">
                  Stop retyping your life into <span className="ext-mark">every job form</span>.
                </h1>
                <p className="ext-lede">
                  Spend your time on the application, not the form. With the Resunova Chrome extension,
                  press Autofill on almost any careers site and your details, saved answers and résumé
                  go in at once, with a first draft for the open questions when you want one. You read
                  it and press Submit yourself.
                </p>

                <div className="ext-cta-row">
                  <InstallButton variant="primary" />
                  <Button component="a" href="#how" variant="outlined" disableElevation size="large">
                    See how it works
                  </Button>
                </div>

                <p className="ext-store-note">
                  Free to install. Works with any Resunova account.{" "}
                  <Link href="/extension/connect/">Already installed? Connect your account</Link>
                </p>

                <ul className="ext-reqs">
                  {REQUIREMENTS.map((r) => (
                    <li key={r}>
                      <span className="ext-tick">
                        <Tick />
                      </span>
                      {r}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="ext-hero-visual">
                <HeroStage />
                <p className="ext-stage-caption">Illustration: a made-up company and profile.</p>
              </div>
            </div>
          </section>

          {/* ── Where it works ───────────────────────────────────────────── */}
          <section className="ext-section">
            <div className="ext-section-head" data-reveal>
              <h2 className="ext-h2">Use it wherever you apply.</h2>
              <p className="ext-section-lede">
                You do not have to check whether a site is supported first. It recognises an
                application form by what is on the page, so it works on a company&apos;s own careers
                site too. These sites get extra handling, and where one only works partly, the card
                says so.
              </p>
            </div>

            <div className="ext-ats-grid">
              {SUPPORTED_ATS.map((ats, i) => (
                <article key={ats.id} className="ext-ats-card" data-tone={ats.tone} data-reveal style={at(i)}>
                  <div className="ext-ats-head">
                    <h3>{ats.name}</h3>
                    <span className="ext-badge">{ats.hosts}</span>
                  </div>
                  <p className="ext-ats-coverage">{ats.coverage}</p>
                  <p className="ext-ats-match">
                    <span>Matches</span>
                    <code>{ats.match}</code>
                  </p>
                </article>
              ))}
            </div>

            <p className="ext-footnote" data-reveal>
              On a page it does not recognise as an application, open the extension from the Chrome
              toolbar and press Fill this page.
            </p>
          </section>

          {/* ── What it saves you: alternating rows ─────────────────────── */}
          <section className="ext-section ext-benefits">
            <div className="ext-section-head" data-reveal>
              <h2 className="ext-h2">The questions that take the longest, handled.</h2>
            </div>
            <div className="ext-rows">
              {FEATURES.map((f, i) => (
                <div key={f.id} className={i % 2 ? "ext-row is-flipped" : "ext-row"} data-tone={f.tone}>
                  <div className="ext-row-text" data-reveal>
                    <h3>{f.title}</h3>
                    <p>{f.body}</p>
                  </div>
                  <div className="ext-row-art" data-reveal aria-hidden="true">
                    <FeatureVisual id={f.id} />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* ── How it works: cards that stack as you scroll ─────────────── */}
          <section className="ext-section ext-how" id="how">
            <div className="ext-how-grid">
              <div className="ext-how-intro">
                <h2 className="ext-h2">Four steps, and you own the last one.</h2>
                <p className="ext-section-lede">
                  Set it up once. After that it is one press on every application, and the final
                  decision is always yours.
                </p>
              </div>
              <ol className="ext-stack">
                {HOW_IT_WORKS.map((s, i) => (
                  <li key={s.step} className="ext-stack-card" style={at(i)}>
                    <span className="ext-step-num">{s.step}</span>
                    <h3>{s.title}</h3>
                    <p>{s.body}</p>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          {/* ── Control: one statement ───────────────────────────────────── */}
          <section className="ext-statement">
            <div className="ext-statement-inner">
              <h2 className="ext-display" data-reveal>
                Nothing goes to an employer until <span className="ext-mark">you press Submit</span>.
              </h2>
              <div className="ext-promises">
                {CONTROL_POINTS.map((c, i) => (
                  <div key={c.title} className="ext-promise" data-reveal style={at(i)}>
                    <h3>{c.title}</h3>
                    <p>{c.body}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* ── FAQ ──────────────────────────────────────────────────────── */}
          <section className="ext-section ext-faq-wrap">
            <div className="ext-faq-intro" data-reveal>
              <h2 className="ext-h2">Questions worth asking.</h2>
              <p className="ext-section-lede">
                What it fills, what it never does, and what happens to your information. The{" "}
                <Link href="/privacy/">privacy policy</Link> has the full detail.
              </p>
            </div>
            <div className="ext-faq">
              {FAQ_ITEMS.map((item) => (
                <details key={item.q} className="ext-faq-item">
                  <summary>
                    {item.q}
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true" className="ext-faq-chev">
                      <path d="M3 5l4 4 4-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </summary>
                  <p>{item.a}</p>
                </details>
              ))}
            </div>
          </section>

          {/* ── Closing CTA ──────────────────────────────────────────────── */}
          <section className="ext-cta-band">
            <div className="ext-mesh ext-mesh-cta" aria-hidden="true" />
            <div className="ext-cta-inner" data-reveal>
              <h2 className="ext-h2 ext-cta-title">Your next application, minus the retyping.</h2>
              <p className="ext-lede">
                Set up your profile once, then let the extension handle the fields you would
                otherwise retype on every single form.
              </p>
              <div className="ext-cta-row ext-cta-row-center">
                <InstallButton variant="primary" />
                <Button component={Link} href="/profile/" variant="outlined" disableElevation size="large">
                  Set up your profile
                </Button>
              </div>
            </div>
          </section>
        </main>

        <footer className="ext-footer">
          <span>© 2026 Resunova</span>
          <nav aria-label="Footer">
            <Link href="/">Home</Link>
            <Link href={JOBS_ENTRY_HREF}>Jobs</Link>
            <Link href="/pricing/">Pricing</Link>
            <Link href="/privacy/">Privacy</Link>
            <Link href="/contact/">Contact</Link>
          </nav>
        </footer>

        <style>{EXT_CSS}</style>
      </div>
    </MuiThemeRegistry>
  );
}

// Fine grain, so the colour fields read as surfaces rather than flat fills.
const GRAIN =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")";

const EXT_CSS = `
  .ext-root {
    min-height: 100dvh;
    background: var(--bg);
    color: var(--text);
    font-family: 'DM Sans', -apple-system, sans-serif;
    --ext-line: var(--border);
    --ext-card: var(--surface);
    --ext-ease: var(--md-easing-emphasized-decelerate, cubic-bezier(0.05, 0.7, 0.1, 1));
    overflow-x: clip;
  }
  .ext-header {
    position: sticky; top: 0; z-index: 50;
    height: 56px; padding: 0 24px;
    display: flex; align-items: center; justify-content: space-between;
    background: var(--glass-bg);
    backdrop-filter: blur(20px); -webkit-backdrop-filter: blur(20px);
    border-bottom: 1px solid var(--ext-line);
  }
  .ext-back {
    font-size: var(--font-size-base); color: var(--dim); text-decoration: none;
    display: flex; align-items: center; gap: 6px;
    transition: color var(--transition);
  }
  .ext-back:hover { color: var(--text); }

  /* ── Type ─────────────────────────────────────────────────────────────── */
  .ext-h1 {
    font-size: 60px; font-weight: 800; letter-spacing: -2.2px; line-height: 1.02;
    margin: 0 0 22px; text-wrap: balance;
  }
  .ext-h2 {
    font-size: 36px; font-weight: 800; letter-spacing: -1.1px; line-height: 1.1;
    margin: 0 0 14px; text-wrap: balance;
  }
  .ext-display {
    font-size: 48px; font-weight: 800; letter-spacing: -1.6px; line-height: 1.06;
    margin: 0 0 48px; max-width: 18ch; text-wrap: balance;
  }
  /* A highlighter stroke behind a phrase, in the brand tint. */
  .ext-mark {
    background: linear-gradient(transparent 58%, var(--accent-bg) 58%, var(--accent-bg) 92%, transparent 92%);
    padding: 0 0.06em;
  }
  .ext-lede {
    font-size: 18px; color: var(--muted); line-height: 1.65;
    margin: 0 0 30px; max-width: 54ch; text-wrap: pretty;
  }
  .ext-section-lede {
    font-size: var(--font-size-lg); color: var(--muted); line-height: 1.72;
    margin: 0; max-width: 58ch; text-wrap: pretty;
  }
  .ext-section-lede a, .ext-store-note a { color: var(--accent-ink, var(--accent)); font-weight: 600; text-decoration: none; }
  .ext-section-lede a:hover, .ext-store-note a:hover { text-decoration: underline; }

  /* ── Hero ─────────────────────────────────────────────────────────────── */
  .ext-hero { position: relative; isolation: isolate; padding: 72px 24px 88px; }
  .ext-mesh {
    position: absolute; inset: 0; z-index: -1; pointer-events: none;
    background:
      radial-gradient(42% 52% at 82% 34%, var(--accent-bg), transparent 70%),
      radial-gradient(34% 44% at 64% 78%, var(--green-bg), transparent 72%),
      radial-gradient(30% 40% at 8% 12%, var(--amber-bg), transparent 70%);
  }
  .ext-mesh::after {
    content: ""; position: absolute; inset: 0;
    background-image: ${GRAIN}; opacity: 0.06; mix-blend-mode: overlay;
  }
  .ext-hero-grid {
    max-width: 1200px; margin: 0 auto;
    display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr);
    gap: 56px; align-items: center;
  }
  .ext-cta-row { display: flex; gap: 12px; flex-wrap: wrap; }
  .ext-cta-row-center { justify-content: center; margin-top: 8px; }
  .ext-store-note { font-size: var(--font-size-base); color: var(--muted); margin: 18px 0 0; }
  .ext-reqs {
    list-style: none; padding: 0; margin: 28px 0 0;
    display: flex; flex-direction: column; gap: 10px;
  }
  .ext-reqs li {
    display: flex; gap: 10px; align-items: flex-start;
    font-size: var(--font-size-base); color: var(--muted); line-height: 1.6;
  }
  .ext-tick {
    width: 18px; height: 18px; border-radius: 6px; flex-shrink: 0; margin-top: 2px;
    display: inline-flex; align-items: center; justify-content: center;
    background: var(--green-bg); color: var(--green-ink);
  }

  /* The illustrated application. Layers sit at different depths and move at
     different rates; --sy is the page's scroll in px, --rx/--ry the tilt. */
  .ext-hero-visual { position: relative; }
  .ext-stage { perspective: 1400px; --rx: 0deg; --ry: 0deg; }
  .ext-stage-inner {
    position: relative; padding: 10px 40px 64px 10px;
    transform: rotateX(var(--rx)) rotateY(var(--ry));
    transform-style: preserve-3d;
    transition: transform 600ms var(--ext-ease);
  }
  .ext-motion .ext-layer {
    transform: translate3d(0, calc(var(--sy, 0) * var(--rate) * -1px), 0);
    will-change: transform;
  }
  .ext-layer[data-depth="1"] { --rate: 0.03; }
  .ext-layer[data-depth="2"] { --rate: 0.12; }

  .ext-browser {
    background: var(--surface); border: 1px solid var(--ext-line); border-radius: 16px;
    box-shadow: 0 30px 70px -24px color-mix(in srgb, var(--accent) 28%, transparent),
                0 8px 22px -10px rgba(15, 23, 42, 0.18);
    overflow: hidden;
  }
  .ext-browser-bar {
    display: flex; align-items: center; gap: 6px; padding: 10px 14px;
    background: var(--surface2); border-bottom: 1px solid var(--ext-line);
  }
  .ext-browser-bar i { width: 9px; height: 9px; border-radius: 50%; background: var(--surface3); }
  .ext-browser-bar span {
    margin-left: 10px; font-size: 12px; color: var(--muted);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .ext-form { padding: 22px 24px 24px; display: flex; flex-direction: column; gap: 12px; }
  .ext-form-kicker { margin: 0; font-size: var(--font-size-sm); font-weight: 600; color: var(--muted); }
  .ext-form-title { margin: -8px 0 4px; font-size: 20px; font-weight: 800; letter-spacing: -0.4px; }
  .ext-frow-pair { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .ext-frow { display: flex; flex-direction: column; gap: 5px; }
  .ext-flabel { font-size: 12px; font-weight: 600; color: var(--muted); }
  .ext-field {
    display: block; min-height: 34px; padding: 7px 11px; border-radius: 8px;
    border: 1px solid var(--ext-line); background: var(--bg);
    font-size: var(--font-size-base); color: var(--text); line-height: 1.45;
  }
  .ext-file { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; }
  .ext-area { min-height: 68px; }
  .ext-fill { display: inline-block; }
  .ext-fill-wrap { display: block; }
  .ext-yesno { display: flex; gap: 8px; }
  .ext-yesno > span {
    padding: 5px 16px; border-radius: 8px; border: 1px solid var(--ext-line);
    font-size: var(--font-size-base); color: var(--muted); background: var(--bg);
  }
  .ext-yesno > .ext-pick { background: var(--accent-bg); color: var(--accent-ink, var(--accent)); border-color: transparent; font-weight: 700; }
  .ext-form-submit {
    align-self: flex-start; margin-top: 4px; padding: 9px 16px; border-radius: 9px;
    border: 1px dashed var(--ext-line); color: var(--muted); font-size: var(--font-size-base); font-weight: 600;
  }

  /* Each value types itself in, then its box flashes the tint once. */
  .ext-motion .ext-fill {
    clip-path: inset(0 100% 0 0);
    animation: ext-type 520ms var(--ext-ease) forwards;
    animation-delay: calc(700ms + var(--i, 0) * 260ms);
  }
  .ext-motion .ext-fill-wrap { animation-duration: 1100ms; }
  .ext-motion .ext-field:has(.ext-fill) {
    animation: ext-flash 900ms ease-out both;
    animation-delay: calc(700ms + var(--i, 0) * 260ms + 300ms);
  }
  .ext-motion .ext-pick {
    opacity: 0.35;
    animation: ext-pick 300ms var(--ext-ease) forwards;
    animation-delay: calc(700ms + var(--i, 0) * 260ms);
  }
  @keyframes ext-type { to { clip-path: inset(0 0 0 0); } }
  @keyframes ext-pick { to { opacity: 1; } }
  @keyframes ext-flash { 0%, 100% { box-shadow: none; } 40% { box-shadow: 0 0 0 3px var(--green-bg); } }

  .ext-panel {
    position: absolute; right: 0; bottom: 0; width: 216px;
    padding: 14px 16px; border-radius: 14px;
    background: color-mix(in srgb, var(--surface) 88%, transparent);
    backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
    border: 1px solid var(--ext-line);
    box-shadow: 0 24px 50px -18px color-mix(in srgb, var(--accent) 34%, transparent),
                inset 0 1px 0 color-mix(in srgb, var(--surface) 70%, transparent);
  }
  .ext-panel-head { display: flex; align-items: center; gap: 8px; font-size: var(--font-size-base); }
  .ext-panel-undo { margin-left: auto; font-size: 12px; font-weight: 700; color: var(--accent-ink, var(--accent)); }
  .ext-panel-big {
    margin: 12px 0 10px; display: flex; align-items: center; gap: 7px;
    font-size: 18px; font-weight: 800; letter-spacing: -0.3px; color: var(--green-ink);
  }
  .ext-panel-sub { margin: 0; font-size: 12px; font-weight: 700; color: var(--muted); }
  .ext-panel-need {
    margin: 6px 0 0; padding: 6px 9px; border-radius: 8px;
    background: var(--amber-bg); color: var(--amber-ink); font-size: 12px; font-weight: 600;
  }
  .ext-motion .ext-panel { opacity: 0; animation: ext-rise 700ms var(--ext-ease) forwards; animation-delay: 2700ms; }

  .ext-flabel-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .ext-chip {
    display: inline-flex; align-items: center; gap: 6px;
    padding: 6px 12px; border-radius: 999px;
    background: var(--accent); color: var(--on-fill);
    font-size: 12px; font-weight: 700;
    box-shadow: 0 10px 24px -10px color-mix(in srgb, var(--accent) 70%, transparent);
  }
  .ext-motion .ext-chip { opacity: 0; animation: ext-rise 600ms var(--ext-ease) forwards; animation-delay: 2000ms; }
  @keyframes ext-rise {
    from { opacity: 0; translate: 0 14px; }
    to   { opacity: 1; translate: 0 0; }
  }
  .ext-stage-caption { margin: 6px 0 0 12px; font-size: 12px; color: var(--muted); }

  /* ── Entrances ───────────────────────────────────────────────────────── */
  .ext-motion [data-reveal] {
    opacity: 0; translate: 0 28px;
    transition: opacity 700ms var(--ext-ease), translate 900ms var(--ext-ease);
    transition-delay: calc(var(--i, 0) * 70ms);
  }
  .ext-motion [data-reveal].is-in { opacity: 1; translate: 0 0; }

  /* ── Sections ────────────────────────────────────────────────────────── */
  .ext-section { max-width: 1200px; margin: 0 auto; padding: 96px 24px; }
  .ext-section-head { margin-bottom: 40px; }

  .ext-ats-grid {
    display: grid; gap: 16px;
    grid-template-columns: repeat(auto-fit, minmax(min(340px, 100%), 1fr));
  }
  /* Each card washes from its own hue into the card surface. The tint tokens
     exist in both themes, and the text that sits on the tint (the badge and
     the "Matches" line) uses the matching -ink colour, which is tuned to be
     read on that tint. */
  .ext-ats-card {
    --tone-bg: var(--accent-bg); --tone-ink: var(--accent-ink, var(--accent));
    position: relative;
    background:
      radial-gradient(120% 90% at 0% 0%, var(--tone-bg), transparent 62%),
      var(--ext-card);
    border: 1px solid var(--ext-line);
    border-radius: 18px; padding: 22px;
    transition: transform 300ms var(--ext-ease), box-shadow 300ms var(--ext-ease), border-color 300ms var(--ext-ease);
  }
  .ext-ats-card:hover {
    transform: translateY(-3px);
    border-color: color-mix(in srgb, var(--tone-ink) 35%, var(--ext-line));
    box-shadow: 0 22px 44px -26px color-mix(in srgb, var(--tone-ink) 55%, transparent);
  }
  [data-tone="green"] { --tone-bg: var(--green-bg); --tone-ink: var(--green-ink); }
  [data-tone="amber"] { --tone-bg: var(--amber-bg); --tone-ink: var(--amber-ink); }
  [data-tone="red"]   { --tone-bg: var(--red-bg);   --tone-ink: var(--red-ink); }
  [data-tone="accent"] { --tone-bg: var(--accent-bg); --tone-ink: var(--accent-ink, var(--accent)); }
  .ext-ats-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 10px; }
  .ext-ats-head h3 { font-size: var(--font-size-xl); font-weight: 700; margin: 0; letter-spacing: -0.3px; }
  .ext-badge {
    font-size: 12px; color: var(--tone-ink); background: var(--tone-bg);
    border-radius: 99px; padding: 3px 9px; white-space: nowrap;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }
  .ext-ats-coverage { font-size: var(--font-size-base); color: var(--muted); line-height: 1.6; margin: 0 0 12px; text-wrap: pretty; }
  .ext-ats-match { display: flex; flex-direction: column; gap: 3px; margin: 0; }
  .ext-ats-match span { font-size: 12px; color: var(--muted); letter-spacing: 0.02em; }
  .ext-ats-match code {
    font-size: 12px; color: var(--tone-ink); word-break: break-all;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }
  .ext-footnote {
    font-size: var(--font-size-base); color: var(--dim); line-height: 1.7;
    margin: 28px 0 0; max-width: 62ch; text-wrap: pretty;
  }

  /* Benefits: alternating text and picture. */
  .ext-benefits { padding-top: 40px; }
  .ext-rows { display: flex; flex-direction: column; gap: 88px; }
  .ext-row {
    display: grid; grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
    gap: 64px; align-items: center;
  }
  .ext-row.is-flipped { grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr); }
  .ext-row.is-flipped .ext-row-text { order: 2; }
  .ext-row-text h3 { font-size: 30px; font-weight: 800; letter-spacing: -0.8px; line-height: 1.12; margin: 0 0 14px; text-wrap: balance; }
  .ext-row-text p { font-size: 16px; color: var(--muted); line-height: 1.7; margin: 0; max-width: 46ch; text-wrap: pretty; }
  .ext-row-art {
    position: relative; isolation: isolate;
    border-radius: 24px; padding: 44px 40px;
    background:
      radial-gradient(90% 80% at 100% 0%, var(--tone-bg), transparent 70%),
      radial-gradient(70% 70% at 0% 100%, var(--tone-bg), transparent 70%),
      var(--surface2);
    overflow: hidden;
  }
  .ext-row-art::after {
    content: ""; position: absolute; inset: 0; z-index: -1;
    background-image: ${GRAIN}; opacity: 0.05; mix-blend-mode: overlay;
  }
  .ext-motion .ext-row-art[data-reveal] { translate: 0 0; scale: 0.96; transition: opacity 700ms var(--ext-ease), scale 900ms var(--ext-ease); }
  .ext-motion .ext-row-art[data-reveal].is-in { scale: 1; }

  .ext-vis {
    position: relative; margin: 0 auto; max-width: 420px;
    background: var(--surface); border: 1px solid var(--ext-line); border-radius: 16px;
    padding: 18px; display: flex; flex-direction: column; gap: 10px;
    box-shadow: 0 26px 50px -30px color-mix(in srgb, var(--tone-ink) 60%, transparent);
  }
  .ext-vis-q { margin: 0; font-size: 12px; font-weight: 700; color: var(--muted); }
  .ext-vis-box {
    padding: 11px 13px; border-radius: 10px; border: 1px solid var(--ext-line); background: var(--bg);
    font-size: var(--font-size-base); line-height: 1.6; color: var(--text);
  }
  .ext-vis-box mark { background: var(--accent-bg); color: var(--accent-ink, var(--accent)); border-radius: 4px; padding: 0 3px; }
  .ext-vis-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .ext-vis-btn {
    display: inline-flex; align-items: center; gap: 6px; padding: 7px 12px; border-radius: 8px;
    background: var(--accent); color: var(--on-fill); font-size: 12px; font-weight: 700;
  }
  .ext-vis-note { font-size: 12px; color: var(--muted); }
  .ext-vis-foot { margin: 2px 0 0; font-size: 12px; color: var(--muted); }

  .ext-qa {
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
    padding: 10px 12px; border-radius: 10px; background: var(--bg); border: 1px solid var(--ext-line);
    font-size: var(--font-size-base); color: var(--text);
  }
  .ext-qa b {
    display: inline-flex; align-items: center; gap: 5px; white-space: nowrap;
    padding: 3px 9px; border-radius: 99px; font-size: 12px;
    background: var(--green-bg); color: var(--green-ink);
  }
  .ext-qa-need b { background: var(--amber-bg); color: var(--amber-ink); }

  .ext-mem {
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
    padding: 9px 12px; border-radius: 10px; background: var(--bg); border: 1px solid var(--ext-line);
  }
  .ext-mem span { display: flex; flex-direction: column; gap: 2px; font-size: 12px; color: var(--muted); }
  .ext-mem b { font-size: var(--font-size-base); color: var(--text); }
  .ext-mem i { font-style: normal; color: var(--muted); font-size: 16px; }

  .ext-trk {
    display: flex; align-items: center; gap: 12px;
    padding: 10px 12px; border-radius: 10px; background: var(--bg); border: 1px solid var(--ext-line);
  }
  .ext-trk-logo {
    width: 30px; height: 30px; border-radius: 9px; flex-shrink: 0;
    display: inline-flex; align-items: center; justify-content: center;
    background: var(--surface2); font-weight: 800; color: var(--muted);
  }
  .ext-trk-text { display: flex; flex-direction: column; font-size: 12px; color: var(--muted); }
  .ext-trk-text b { font-size: var(--font-size-base); color: var(--text); }
  .ext-trk-st {
    margin-left: auto; padding: 3px 9px; border-radius: 99px; font-size: 12px; font-weight: 700;
    background: var(--surface2); color: var(--muted);
  }
  .ext-trk-st.is-applied { background: var(--green-bg); color: var(--green-ink); }

  .ext-motion .ext-row-art.is-in .ext-qa,
  .ext-motion .ext-row-art.is-in .ext-mem,
  .ext-motion .ext-row-art.is-in .ext-trk {
    animation: ext-rise 600ms var(--ext-ease) both;
    animation-delay: calc(200ms + var(--i, 0) * 120ms);
  }

  /* How it works: each card sticks a little lower than the last, so they
     stack as the page scrolls. Sticky needs no script and no motion. */
  .ext-how-grid {
    display: grid; grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.2fr); gap: 64px; align-items: start;
  }
  .ext-how-intro { position: sticky; top: 104px; }
  .ext-stack { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 24px; }
  .ext-stack-card {
    position: sticky; top: calc(96px + var(--i, 0) * 18px);
    padding: 28px 30px; border-radius: 20px;
    background: var(--surface); border: 1px solid var(--ext-line);
    box-shadow: 0 -10px 40px -24px rgba(15, 23, 42, 0.28);
  }
  .ext-stack-card h3 { font-size: 22px; font-weight: 800; letter-spacing: -0.4px; margin: 14px 0 8px; }
  .ext-stack-card p { font-size: var(--font-size-lg); color: var(--muted); line-height: 1.68; margin: 0; max-width: 56ch; text-wrap: pretty; }
  .ext-step-num {
    width: 36px; height: 36px; border-radius: 11px;
    background: var(--accent-bg); color: var(--accent-ink, var(--accent));
    display: inline-flex; align-items: center; justify-content: center;
    font-weight: 800; font-size: 16px;
  }

  /* One statement, set large, then the three promises beneath it. */
  .ext-statement {
    position: relative; isolation: isolate;
    background:
      radial-gradient(60% 80% at 100% 0%, var(--accent-bg), transparent 70%),
      radial-gradient(50% 70% at 0% 100%, var(--green-bg), transparent 70%),
      var(--surface2);
    border-top: 1px solid var(--ext-line); border-bottom: 1px solid var(--ext-line);
  }
  .ext-statement::after {
    content: ""; position: absolute; inset: 0; z-index: -1;
    background-image: ${GRAIN}; opacity: 0.05; mix-blend-mode: overlay;
  }
  .ext-statement-inner { max-width: 1200px; margin: 0 auto; padding: 104px 24px; }
  .ext-promises { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0; }
  .ext-promise { padding: 4px 32px 4px 0; }
  .ext-promise + .ext-promise { padding-left: 32px; border-left: 1px solid var(--ext-line); }
  .ext-promise h3 { font-size: var(--font-size-xl); font-weight: 800; letter-spacing: -0.3px; margin: 0 0 10px; }
  .ext-promise p { font-size: var(--font-size-base); color: var(--muted); line-height: 1.7; margin: 0; text-wrap: pretty; }

  /* FAQ: heading on the left stays while the answers scroll on the right. */
  .ext-faq-wrap {
    display: grid; grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.2fr); gap: 64px; align-items: start;
  }
  .ext-faq-intro { position: sticky; top: 104px; }
  .ext-faq { display: flex; flex-direction: column; gap: 10px; }
  .ext-faq-item {
    border: 1px solid var(--ext-line); border-radius: 14px;
    background: var(--ext-card); overflow: hidden;
    transition: border-color 250ms var(--ext-ease);
  }
  .ext-faq-item[open] { border-color: color-mix(in srgb, var(--accent) 35%, var(--ext-line)); }
  .ext-faq-item summary {
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
    padding: 18px 20px; cursor: pointer; list-style: none;
    font-size: var(--font-size-lg); font-weight: 600;
  }
  .ext-faq-item summary:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; border-radius: 14px; }
  .ext-faq-item summary::-webkit-details-marker { display: none; }
  .ext-faq-chev { color: var(--dim); flex-shrink: 0; transition: transform var(--transition); }
  .ext-faq-item[open] .ext-faq-chev { transform: rotate(180deg); }
  .ext-faq-item p {
    padding: 0 20px 18px; margin: 0;
    font-size: var(--font-size-base); color: var(--muted); line-height: 1.7; text-wrap: pretty;
  }

  /* Closing band. */
  .ext-cta-band { position: relative; isolation: isolate; padding: 120px 24px; text-align: center; overflow: hidden; }
  .ext-mesh-cta {
    background:
      radial-gradient(40% 60% at 50% 0%, var(--accent-bg), transparent 72%),
      radial-gradient(36% 60% at 18% 100%, var(--green-bg), transparent 72%),
      radial-gradient(36% 60% at 84% 100%, var(--amber-bg), transparent 72%);
  }
  .ext-cta-inner { max-width: 720px; margin: 0 auto; }
  .ext-cta-title { font-size: 44px; letter-spacing: -1.4px; }
  .ext-cta-band .ext-lede { margin-left: auto; margin-right: auto; }

  .ext-footer {
    border-top: 1px solid var(--ext-line);
    padding: 28px 24px; display: flex; flex-wrap: wrap; gap: 16px;
    align-items: center; justify-content: space-between;
    font-size: var(--font-size-base); color: var(--dim);
    max-width: 1200px; margin: 0 auto;
  }
  .ext-footer nav { display: flex; flex-wrap: wrap; gap: 18px; }
  .ext-footer a { color: var(--dim); text-decoration: none; }
  .ext-footer a:hover { color: var(--text); }

  /* ── Narrow screens ──────────────────────────────────────────────────── */
  @media (max-width: 980px) {
    .ext-hero-grid, .ext-row, .ext-row.is-flipped, .ext-how-grid, .ext-faq-wrap { grid-template-columns: minmax(0, 1fr); gap: 40px; }
    .ext-row.is-flipped .ext-row-text { order: 0; }
    .ext-how-intro, .ext-faq-intro { position: static; }
    .ext-promises { grid-template-columns: minmax(0, 1fr); gap: 24px; }
    .ext-promise, .ext-promise + .ext-promise { padding: 0; border-left: 0; }
  }
  @media (max-width: 720px) {
    .ext-hero { padding: 40px 20px 56px; }
    .ext-h1 { font-size: 38px; letter-spacing: -1.2px; }
    .ext-h2 { font-size: 28px; }
    .ext-display { font-size: 32px; letter-spacing: -0.9px; margin-bottom: 32px; }
    .ext-row-text h3 { font-size: 24px; }
    .ext-cta-title { font-size: 30px; }
    .ext-lede { font-size: 16px; }
    .ext-section { padding: 64px 20px; }
    .ext-statement-inner { padding: 72px 20px; }
    .ext-rows { gap: 64px; }
    .ext-row-art { padding: 24px 16px; border-radius: 18px; }
    .ext-stage-inner { padding: 0 12px 56px 0; }
    .ext-panel { width: 184px; }
    .ext-frow-pair { grid-template-columns: 1fr; }
    .ext-stack-card { padding: 22px 20px; }
    .ext-cta-band { padding: 80px 20px; }
    .ext-cta-row { flex-direction: column; }
  }

  @media (prefers-reduced-motion: reduce) {
    .ext-back, .ext-faq-chev, .ext-ats-card, .ext-stage-inner, .ext-faq-item { transition: none; }
    .ext-ats-card:hover { transform: none; }
  }
`;
