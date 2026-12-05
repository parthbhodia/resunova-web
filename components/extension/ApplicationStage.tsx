"use client";

/**
 * The illustrated application the extension fills: a made-up company
 * (Northwind Labs) and profile (Ada Lovelace), the same ones the Chrome Web
 * Store screenshots use. Shown in the /extension hero and on the homepage.
 * Wherever it appears, the caption under it says it is an illustration.
 *
 * Motion lives entirely in STAGE_CSS and switches on only when an ancestor
 * carries `ext-motion`. Without it every value is already in place, so the
 * picture is complete with no JavaScript and under reduced motion. An ancestor
 * that also carries `ext-wait` holds the fill still until it removes the class.
 */

import type { CSSProperties } from "react";
import { LogoMark } from "@/components/BrandLogo";

/** Index-driven stagger without inline style objects at every call site. */
export const at = (i: number) => ({ "--i": i }) as CSSProperties;

export function Tick() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Spark() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 2l2.2 6.6L21 11l-6.8 2.4L12 20l-2.2-6.6L3 11l6.8-2.4z" fill="currentColor" />
    </svg>
  );
}

/** One field of the made-up application. */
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

export function ApplicationStage() {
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

export const STAGE_CSS = `
  /* The illustrated application. Layers sit at different depths and move at
     different rates; --sy is the page's scroll in px, --rx/--ry the tilt. */
  .ext-hero-visual { position: relative; }
  .ext-stage {
    perspective: 1400px; --rx: 0deg; --ry: 0deg;
    --ext-line: var(--border);
    --ext-ease: var(--md-easing-emphasized-decelerate, cubic-bezier(0.05, 0.7, 0.1, 1));
  }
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

  /* A copy below the fold is set up before it is seen and held still until it
     scrolls into view, so the fill plays when someone is looking at it. */
  .ext-wait .ext-stage, .ext-wait .ext-stage * { animation-play-state: paused; }

  @media (max-width: 720px) {
    /* The panel is ~190px tall; this much room puts its top over the Submit
       button rather than over the drafted answer. */
    .ext-stage-inner { padding: 0 12px 128px 0; }
    /* Stacked on a phone, the scroll parallax only drifts the panel up over
       the form, so the layers stay put here. */
    .ext-motion .ext-layer { transform: none; }
    .ext-panel { width: 184px; }
    .ext-frow-pair { grid-template-columns: 1fr; }
  }
  @media (prefers-reduced-motion: reduce) {
    .ext-stage-inner { transition: none; }
  }
`;
