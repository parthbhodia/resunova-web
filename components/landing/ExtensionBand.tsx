"use client";

/**
 * Homepage band for the Chrome extension, right after the Jobs band: the feed
 * finds the job, the extension fills the application.
 *
 * It reuses the /extension hero's illustrated application (ApplicationStage)
 * and its mesh background, in the homepage's own section rhythm. The copy says
 * what the extension does for the reader, and every claim is one the shipped
 * extension keeps: it fills what it is sure of and lists the rest, drafts from
 * the profile and the posting, and never presses Submit.
 *
 * Motion follows the /extension rules. The band renders complete without
 * JavaScript and under prefers-reduced-motion. After hydration it is set up
 * (`ext-motion`) and held still (`ext-wait`) while it is off screen, and the
 * form fills itself once the band scrolls into view, so the reader sees it
 * happen rather than arriving at a finished picture.
 */

import { useEffect, useRef } from "react";
import Link from "next/link";
import { ApplicationStage, STAGE_CSS, Spark, Tick } from "@/components/extension/ApplicationStage";
import { CHROME_STORE_URL, SUPPORTED_ATS } from "@/lib/extensionContent";
import { T } from "@/components/landing/landingTheme";

/** Turns the fill on when the band scrolls into view. Exported for the test. */
export function useExtensionBandMotion(ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    if (typeof window.matchMedia !== "function" || typeof window.IntersectionObserver !== "function") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    root.classList.add("ext-motion", "ext-wait");
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        root.classList.remove("ext-wait");
        io.disconnect();
      },
      { threshold: 0.3 },
    );
    io.observe(root.querySelector(".ext-stage") ?? root);

    return () => {
      io.disconnect();
      root.classList.remove("ext-motion", "ext-wait");
    };
  }, [ref]);
}

/** The sites with their own handling, named once, from the same list /extension uses. */
const NAMED_SITES = SUPPORTED_ATS.filter((a) => a.id !== "field-labels").map((a) => a.name);

function listOf(names: string[]): string {
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export default function ExtensionBand({ C }: { C: Record<string, string> }) {
  const ref = useRef<HTMLElement>(null);
  useExtensionBandMotion(ref);

  return (
    <section id="extension" ref={ref} className="lp-ext" style={{ background: C.bg }}>
      <div className="lp-ext-mesh" aria-hidden="true" />
      <div className="lp-ext-grid">
        <div className="lp-ext-copy">
          <span className="lp-ext-pill">
            <span className="lp-ext-dot" aria-hidden="true" />
            New · Chrome extension
          </span>
          <h2 className="lp-ext-h2">
            Stop retyping your résumé into <span className="lp-ext-mark">every job form</span>.
          </h2>
          <p className="lp-ext-lede">
            Open an application, press Autofill, and your details, saved answers and résumé file go
            in at once. Spend the time you save on the questions that decide the interview.
          </p>
          <ul className="lp-ext-points">
            <li>
              <span className="lp-ext-ico">
                <Tick />
              </span>
              Fills every field it is sure about, and lists the questions it left for you.
            </li>
            <li>
              <span className="lp-ext-ico">
                <Spark />
              </span>
              Drafts the open questions from your profile and the job posting, for you to edit.
            </li>
            <li>
              <span className="lp-ext-ico">
                <Tick />
              </span>
              Never presses Submit, and Undo puts the form back as you found it.
            </li>
          </ul>
          <div className="lp-ext-ctas">
            <a className="lp-ext-cta" href={CHROME_STORE_URL} target="_blank" rel="noopener noreferrer">
              Add to Chrome
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M7 17 17 7M9 7h8v8" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </a>
            <Link className="lp-ext-more" href="/extension/">
              See how it works <span aria-hidden="true">→</span>
            </Link>
          </div>
          <p className="lp-ext-note">
            Free to install. Works on {listOf(NAMED_SITES)}, and on most other careers sites by reading
            each field&rsquo;s label.
          </p>
        </div>

        <div className="lp-ext-visual">
          <ApplicationStage />
          <p className="ext-stage-caption">Illustration: a made-up company and profile.</p>
        </div>
      </div>
      <style>{STAGE_CSS + bandCss()}</style>
    </section>
  );
}

function bandCss(): string {
  return `
  .lp-ext {
    position: relative; isolation: isolate; overflow: hidden;
    padding: 104px 40px 96px; scroll-margin-top: 120px;
    color: var(--text);
  }
  .lp-ext-mesh {
    position: absolute; inset: 0; z-index: -1; pointer-events: none;
    background:
      radial-gradient(40% 55% at 80% 40%, var(--accent-bg), transparent 70%),
      radial-gradient(32% 45% at 62% 85%, var(--green-bg), transparent 72%),
      radial-gradient(30% 42% at 6% 14%, var(--amber-bg), transparent 70%);
  }
  .lp-ext-grid {
    max-width: 1200px; margin: 0 auto;
    display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr);
    gap: 56px; align-items: center;
  }
  .lp-ext-pill {
    display: inline-flex; align-items: center; gap: 8px; margin-bottom: 18px;
    padding: 5px 13px; border-radius: 999px;
    background: var(--accent-bg); color: var(--accent-ink, var(--accent));
    font-size: 12px; font-weight: 700; letter-spacing: 0.2px;
  }
  .lp-ext-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--green); box-shadow: 0 0 8px var(--green); }
  .lp-ext-h2 {
    font-size: clamp(30px, 4vw, 46px); font-weight: 800; line-height: 1.1;
    letter-spacing: -0.03em; margin: 0 0 18px; text-wrap: balance;
  }
  .lp-ext-mark {
    background: linear-gradient(transparent 58%, var(--accent-bg) 58%, var(--accent-bg) 92%, transparent 92%);
    padding: 0 0.06em;
  }
  .lp-ext-lede {
    font-size: 18px; line-height: 1.6; color: var(--muted);
    margin: 0 0 24px; max-width: 52ch; text-wrap: pretty;
  }
  .lp-ext-points { list-style: none; padding: 0; margin: 0 0 30px; display: flex; flex-direction: column; gap: 12px; }
  .lp-ext-points li {
    display: flex; gap: 12px; align-items: flex-start;
    font-size: 15px; line-height: 1.55; color: var(--text); max-width: 52ch;
  }
  .lp-ext-ico {
    width: 22px; height: 22px; border-radius: 7px; flex-shrink: 0; margin-top: 1px;
    display: inline-flex; align-items: center; justify-content: center;
    background: var(--green-bg); color: var(--green-ink);
  }
  .lp-ext-points li:nth-child(2) .lp-ext-ico { background: var(--accent-bg); color: var(--accent-ink, var(--accent)); }
  .lp-ext-ctas { display: flex; align-items: center; gap: 22px; flex-wrap: wrap; }
  .lp-ext-cta {
    display: inline-flex; align-items: center; gap: 9px;
    min-height: 48px; padding: 0 24px; border-radius: 999px;
    background: ${T.hot}; color: ${T.hotInk};
    font-size: 16px; font-weight: 700; text-decoration: none; white-space: nowrap;
    box-shadow: 0 8px 18px rgba(212, 119, 47, 0.28);
    transition: transform 150ms var(--ext-ease, ease), background 150ms ease, box-shadow 150ms ease;
  }
  .lp-ext-cta:hover { background: ${T.hotHover}; transform: translateY(-2px); box-shadow: 0 10px 22px rgba(212, 119, 47, 0.36); }
  .lp-ext-cta:focus-visible, .lp-ext-more:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
  .lp-ext-more {
    display: inline-flex; align-items: center; gap: 6px; min-height: 44px;
    color: var(--accent-ink, var(--accent)); font-size: 15px; font-weight: 700; text-decoration: none;
  }
  .lp-ext-more:hover { text-decoration: underline; }
  .lp-ext-note { margin: 18px 0 0; font-size: var(--font-size-base); line-height: 1.6; color: var(--muted); max-width: 52ch; }
  .lp-ext-visual { position: relative; }

  @media (max-width: 980px) {
    .lp-ext-grid { grid-template-columns: minmax(0, 1fr); gap: 40px; }
  }
  @media (max-width: 720px) {
    .lp-ext { padding: 64px 20px 56px; }
    .lp-ext-lede { font-size: 16px; }
    .lp-ext-ctas { gap: 10px; }
  }
  @media (prefers-reduced-motion: reduce) {
    .lp-ext-cta { transition: none; }
    .lp-ext-cta:hover { transform: none; }
  }
`;
}
