"use client";

/**
 * The inline one-by-one fix flow: the queue row expands in place, no
 * navigation, no side panel. Patterned after what the category leaders do
 * (Jobscan Power Edit: pick between versions, one-click accept; Teal: Ignore
 * is a first-class action) with none of the old AI narration — every word on
 * screen is about the resume, not the model.
 *
 * Presentational + local choice state only. The caller owns the fetch (this
 * component just renders its phases) and the apply.
 */

import React, { useState } from "react";
import { FS, FW } from "@/lib/typography";
import { gapFixAppendDelta } from "@/lib/gapFixAppendDelta";
import type { QueueItem } from "@/lib/tailorWorkQueue";
import {
  draftFactFromSuggestion,
  factDiffersFromDraft,
  FACT_FIELD_MAX,
  type ConfirmedFact,
} from "@/lib/tailorConfirmFacts";
import {
  educationAlreadyPresent,
  educationDraftFromRequirement,
  educationDraftToEntry,
  isEducationDraftValid,
} from "@/lib/educationEntry";
import {
  draftBulletFromGuidance,
  emptyFixGuidance,
  guidanceIsEmpty,
  parseToolList,
  roleOptions,
  type FixGuidance,
} from "@/lib/tailorFixInput";
import type {
  StructuredResume,
  StructuredResumeEducation,
} from "@/store/resumeAnalyzeStore";

/** One suggestion in the canonical /api/suggest-gap-fix shape. */
export interface FixSuggestion {
  id: string;
  /** Section label ("Work Experience"). NOT the employer — see
   *  draftFactFromSuggestion for why that distinction bit once already. */
  section: string;
  /** The company/context the targeted bullet sits under. Optional: the model
   *  does not always fill it, and an absent employer is better than a wrong
   *  one in a sentence the user is asked to vouch for. */
  employer?: string;
  original: string;
  suggested: string;
  reason: string;
  priority: string;
  /** Server-set provenance ladder (snake_case: this mirrors the wire shape).
   *  "high" = the rewrite names tech the résumé doesn't evidence; "medium" =
   *  an unsourced numeral. Aggressive mode ships these instead of dropping
   *  them (founder-directed 2026-08-13: "that is why they pay us to use
   *  aggressive mode") — which only stays honest if the badge is VISIBLE.
   *  The founder pasted a C++ splice from this picker and asked "Do you think
   *  this makes sense?": the server had marked it, the card wasn't showing
   *  the mark. */
  risk_level?: string;
  /** The exact words the résumé doesn't back — the candidate's to vouch for. */
  unverified_terms?: string[];
  unverified_numerals?: string[];
  /** Aggressive: retitle the existing role this rewrite sits under. */
  suggested_role?: string;
  original_role?: string;
  /** "summary" when the change is a sentence for the résumé's summary and
   *  not a bullet rewrite: the employer's field on a résumé from another one. */
  target?: string;
  /** The sentence a summary suggestion adds, on its own. */
  added?: string;
}

/** A sentence for the summary, not a bullet rewrite. */
export function isSummarySuggestion(s: Pick<FixSuggestion, "target" | "section">): boolean {
  return (s.target ?? "").trim().toLowerCase() === "summary";
}

/** Words the résumé doesn't back, for the caution line. */
function unverifiedWords(s: FixSuggestion): string[] {
  return [...(s.unverified_terms ?? []), ...(s.unverified_numerals ?? [])]
    .map((t) => String(t).trim())
    .filter(Boolean);
}

export type FixExpansionState =
  | { phase: "loading" }
  | { phase: "ready"; suggestions: FixSuggestion[] }
  | { phase: "info" } // contextual "What's this?" explainer
  | { phase: "credential" } // degree/licence: belongs in Education, not a bullet
  | { phase: "error"; message: string };

const label: React.CSSProperties = {
  fontSize: FS.micro,
  fontWeight: FW.bold,
  letterSpacing: "0.07em",
  textTransform: "uppercase",
  color: "var(--muted)",
  marginBottom: 3,
};

const card: React.CSSProperties = {
  margin: "0 8px 10px 30px",
  border: "1px solid var(--border)",
  borderRadius: 10,
  background: "var(--surface, var(--bg))",
  padding: 12,
};

const ghostBtn: React.CSSProperties = {
  background: "none",
  border: "1px solid var(--border)",
  borderRadius: 8,
  fontSize: FS.body,
  fontWeight: FW.semibold,
  color: "var(--text)",
  padding: "7px 12px",
  cursor: "pointer",
};

const primaryBtn: React.CSSProperties = {
  background: "var(--green-ink, #16a34a)",
  color: "var(--on-fill, #fff)",
  border: 0,
  borderRadius: 8,
  fontSize: FS.body,
  fontWeight: FW.bold,
  padding: "7px 16px",
  cursor: "pointer",
};

function Skeleton() {
  return (
    <div>
      <div style={label}>Writing suggestions…</div>
      {["92%", "78%", "55%"].map((w) => (
        <div key={w} className="rn-fix-skel" style={{ width: w }} />
      ))}
    </div>
  );
}

/** Suggested text with the added words highlighted when it is a clean append. */
function SuggestedText({ s }: { s: FixSuggestion }) {
  const delta = gapFixAppendDelta(s.original, s.suggested);
  if (delta.kind !== "append") return <>{s.suggested}</>;
  return (
    <>
      {s.suggested.slice(0, delta.addedStart)}
      <mark
        style={{
          background: "var(--green-bg, rgba(5,150,105,0.12))",
          color: "inherit",
          borderRadius: 5,
          padding: "0 3px",
          fontWeight: FW.semibold,
          boxDecorationBreak: "clone",
          WebkitBoxDecorationBreak: "clone",
        }}
      >
        {s.suggested.slice(delta.addedStart, delta.addedEnd)}
      </mark>
      {s.suggested.slice(delta.addedEnd)}
    </>
  );
}

/** One labelled text input for the credential form. */
function FieldInput({
  label: text,
  value,
  placeholder,
  onChange,
}: {
  label: string;
  value: string;
  placeholder?: string;
  onChange: (v: string) => void;
}) {
  return (
    <label style={{ display: "grid", gap: 3 }}>
      <span style={{ fontSize: FS.small, color: "var(--muted)", fontWeight: FW.semibold }}>{text}</span>
      <input
        type="text"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        style={{
          padding: "7px 9px",
          borderRadius: 7,
          border: "1px solid var(--border)",
          background: "var(--surface)",
          color: "var(--text)",
          fontSize: FS.small,
          fontFamily: "inherit",
        }}
      />
    </label>
  );
}

const fieldStyle: React.CSSProperties = {
  display: "block", width: "100%", marginTop: 3, font: "inherit",
  fontSize: FS.small, lineHeight: 1.5, color: "var(--text)",
  background: "var(--card)", border: "1px solid var(--border)",
  borderRadius: 8, padding: 7, resize: "vertical", boxSizing: "border-box",
};

const fieldLabel: React.CSSProperties = { display: "block", fontSize: FS.caption, color: "var(--muted)" };

/**
 * The two inputs that are new to this form: tools the user vouches for and a
 * steering line for the writer. Shared by the correction form (results on
 * screen) and the empty state (nothing on screen), so both take the same
 * input and send it the same way.
 */
function ToolsAndSteerFields({
  toolsRaw,
  steer,
  onTools,
  onSteer,
}: {
  toolsRaw: string;
  steer: string;
  onTools: (v: string) => void;
  onSteer: (v: string) => void;
}) {
  return (
    <>
      <label style={fieldLabel}>
        Tools you used, even if they are not on your résumé yet (optional)
        <textarea
          value={toolsRaw}
          rows={1}
          maxLength={FACT_FIELD_MAX}
          placeholder="Terraform, AWS, an internal tool"
          onChange={(e) => onTools(e.target.value)}
          style={fieldStyle}
        />
      </label>
      <label style={fieldLabel}>
        Anything the writer should know? (optional)
        <textarea
          value={steer}
          rows={2}
          maxLength={FACT_FIELD_MAX}
          placeholder="Keep it to one line. Mention the migration, not the on-call work."
          onChange={(e) => onSteer(e.target.value)}
          style={fieldStyle}
        />
      </label>
    </>
  );
}

export function TailorFixExpansion({
  item,
  state,
  applying,
  onApply,
  onIgnore,
  onTryFix,
  onRewriteWithFacts,
  onRewriteWithGuidance,
  onAddOwnBullet,
  scoreFix,
  onAddEducation,
  onAddSkill,
  structuredResume,
  onClose,
}: {
  item: QueueItem;
  state: FixExpansionState;
  /** An apply is in flight — disable the buttons rather than double-submit. */
  applying?: boolean;
  onApply: (suggestion: FixSuggestion, editedText: string | null) => void;
  onIgnore: () => void;
  /** Contextual info card: run the normal fix flow anyway. */
  onTryFix?: () => void;
  /** Re-run the rewrite grounded in what the user says they actually did.
   *  Absent ⇒ the confirm step does not render and behaviour is unchanged. */
  onRewriteWithFacts?: (fact: ConfirmedFact) => void;
  /** Re-run the rewrite with everything the user handed over: facts, tools
   *  they vouch for, and a steering line for the writer. The empty state's
   *  primary path. Absent ⇒ falls back to onRewriteWithFacts for the facts. */
  onRewriteWithGuidance?: (guidance: FixGuidance) => void;
  /** Write a line the user typed themselves under the role they picked.
   *  `tools` are the technologies the line brings in, for the Skills follow-up.
   *  Absent ⇒ the write-it-myself path does not render. */
  onAddOwnBullet?: (text: string, entryPath: string, tools: string[]) => Promise<void> | void;
  /** Write a credential into the résumé's Education section. Absent ⇒ the form
   *  degrades to instructions, so a caller that cannot write still explains. */
  onAddEducation?: (entry: StructuredResumeEducation) => Promise<void> | void;
  /** Write a missing keyword into the résumé's Skills section (founder-asked
   *  2026-08-15: "shouldnt we add it there ? such skills ?"). A bare tool
   *  keyword makes sense there by construction — no bullet story to disturb —
   *  while the bullet weave stays the stronger option for the recruiter.
   *  Returns false when the term is already listed. Keyword rows only;
   *  absent ⇒ no affordance. */
  onAddSkill?: (item: { name: string }) => boolean;
  /** Only used to warn about a duplicate entry. */
  structuredResume?: StructuredResume | null;
  /** Recount the deterministic match with this one rewrite applied. */
  scoreFix?: (original: string, suggested: string) => Promise<{ before: number; after: number } | null>;
  onClose: () => void;
}) {
  const [chosen, setChosen] = useState(0);
  const [editText, setEditText] = useState<string | null>(null);
  /** Default OFF: a job title changes only when the person ticks the box. */
  const [keepRoleTitle, setKeepRoleTitle] = useState(false);
  /**
   * Recount, stamped with the suggestion it describes.
   *
   * The key is what makes a late response safe: picking version B and seeing
   * version A's number is the quiet wrongness this line exists to remove, and
   * comparing keys at render time handles it without clearing state
   * synchronously inside the effect.
   */
  const [delta, setDelta] = useState<{ key: string; before: number; after: number } | null>(null);

  /** null = not correcting; an object = the correction form is open. */
  const [correction, setCorrection] = useState<ConfirmedFact | null>(null);
  /** Tools and steering typed alongside a correction or in the empty state. */
  const [guidance, setGuidance] = useState<FixGuidance>(() => emptyFixGuidance());
  const [toolsRaw, setToolsRaw] = useState("");
  /** The write-it-myself editor: the line and the role it goes under. */
  const [ownBullet, setOwnBullet] = useState<{ text: string; path: string } | null>(null);
  const [ownSaving, setOwnSaving] = useState(false);
  const roles = roleOptions(structuredResume);
  const facts = guidance.facts ?? { where: "", what: "", outcome: "" };
  const setFact = (key: keyof ConfirmedFact, value: string) =>
    setGuidance({ ...guidance, facts: { ...facts, [key]: value } });
  const fullGuidance = (): FixGuidance => ({ ...guidance, tools: parseToolList(toolsRaw) });
  const canWriteOwn = Boolean(onAddOwnBullet) && roles.length > 0;
  const openOwnBullet = () => {
    const g = fullGuidance();
    const where = facts.where.trim().toLowerCase();
    const picked = roles.find((r) => r.label.toLowerCase() === where) ?? roles[0];
    setOwnBullet({ text: draftBulletFromGuidance(g), path: picked?.path ?? "exp.0" });
  };
  // Credential form. Seeded from the requirement so the common case is
  // confirm-and-save; keyed on item.id so switching rows never carries one
  // row's typed school onto another's degree.
  const [eduDraft, setEduDraft] = useState(() => educationDraftFromRequirement(item.name));
  const [eduSaving, setEduSaving] = useState(false);
  // No reseed logic here on purpose: the caller keys this component on the row
  // id, so switching rows remounts it and the initializer above runs fresh.
  // The alternatives are both worse -- an effect paints one frame of the
  // previous row's draft, and a render-phase ref write is what the
  // react-hooks/refs rule exists to stop.
  const eduValid = isEducationDraftValid(eduDraft);
  const eduDuplicate =
    eduValid && structuredResume
      ? educationAlreadyPresent(structuredResume, educationDraftToEntry(eduDraft))
      : false;

  const suggestions = state.phase === "ready" ? state.suggestions : [];
  const current = suggestions[Math.min(chosen, Math.max(0, suggestions.length - 1))];
  const applySuggestion = (s: FixSuggestion, edited: string | null) => {
    onApply(keepRoleTitle && s.suggested_role?.trim() ? s : { ...s, suggested_role: undefined }, edited);
  };

  /**
   * Recount whenever the chosen suggestion changes.
   *
   * Guarded so a late response from a previously-selected version cannot land
   * under a different one — picking version B and seeing version A's number is
   * exactly the kind of quiet wrongness this line exists to remove.
   */
  React.useEffect(() => {
    if (!scoreFix || !current?.original || !current?.suggested) return;
    const key = `${current.original}\u0000${current.suggested}`;
    let live = true;
    void scoreFix(current.original, current.suggested)
      .then((r) => { if (live && r) setDelta({ key, ...r }); })
      .catch(() => { /* a missing line is honest; a wrong one is not */ });
    return () => { live = false; };
  }, [scoreFix, current?.original, current?.suggested]);

  /** Only render a recount that belongs to what is on screen right now. */
  const shownDelta =
    delta && current && delta.key === `${current.original}\u0000${current.suggested}`
      ? delta
      : null;
  const draft = draftFactFromSuggestion(current);
  // Correcting is OFFERED, never gated on. This used to be a blocking step —
  // the suggestion sat fully generated behind a card that quoted the user's
  // own résumé back at them and asked "Check this is true", whose Yes button
  // did nothing but dismiss itself. Founder, verbatim: "if it is mentioned in
  // the resume it is obv true." The two real functions survive as affordances
  // on the result: provenance (the bullet is shown, labelled as read from the
  // résumé) and the correct-it path (extraction CAN misread a document, and a
  // corrected fact re-grounds the rewrite and lowers its risk badge).
  const canCorrect = Boolean(onRewriteWithFacts || onRewriteWithGuidance) && draft !== null;

  /**
   * The Skills-section route, keyword rows only. A qualification or
   * responsibility has no one-word form a skills list can carry, so offering
   * it there would recreate the credential-in-a-bullet category error in the
   * other direction.
   */
  const [skillNote, setSkillNote] = useState<string | null>(null);
  const canAddSkill = Boolean(onAddSkill) && item.kind === "keyword";
  const addToSkills = () => {
    if (!onAddSkill) return;
    if (onAddSkill({ name: item.name })) {
      onClose();
    } else {
      // Said out loud, never silently pretended: the term is already on the
      // skills list, so there is nothing to write.
      setSkillNote("Already listed in your Skills section.");
    }
  };

  return (
    <div style={card} data-testid="fix-expansion">
      {ownBullet ? (
        /* Write it myself. The user's line, under the role they pick, with no
           model in between. Reachable from the empty state and from a failed
           fetch, which is why it sits ahead of the phase branches: the writer
           being down is not a reason they cannot add a line they know they
           did. Pre-filled from whatever they typed in the facts form so they
           edit rather than start from blank. */
        <div>
          <div style={label}>Your line</div>
          <label style={fieldLabel}>
            Goes under
            <select
              value={ownBullet.path}
              aria-label="Which role this goes under"
              onChange={(e) => setOwnBullet({ ...ownBullet, path: e.target.value })}
              style={{ ...fieldStyle, resize: "none", minHeight: 44 }}
            >
              {roles.map((r) => (
                <option key={r.path} value={r.path}>{r.label}</option>
              ))}
            </select>
          </label>
          <label style={{ ...fieldLabel, marginTop: 8 }}>
            The bullet, in your words
            <textarea
              value={ownBullet.text}
              aria-label="Write the bullet yourself"
              rows={3}
              maxLength={FACT_FIELD_MAX}
              placeholder={`Led the ${item.name} work for…`}
              onChange={(e) => setOwnBullet({ ...ownBullet, text: e.target.value })}
              style={{ ...fieldStyle, border: "1px solid var(--accent)" }}
            />
          </label>
          <p style={{ margin: "6px 0 0", fontSize: FS.caption, color: "var(--muted)", lineHeight: 1.5 }}>
            Only add work you can speak to in an interview. Tools you named are added to your
            Skills section too.
          </p>
          <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
            <button
              type="button"
              style={{ ...primaryBtn, opacity: ownBullet.text.trim() && !ownSaving ? 1 : 0.5 }}
              disabled={!ownBullet.text.trim() || ownSaving}
              onClick={async () => {
                if (!onAddOwnBullet || !ownBullet.text.trim()) return;
                setOwnSaving(true);
                try {
                  await onAddOwnBullet(ownBullet.text.trim(), ownBullet.path, parseToolList(toolsRaw));
                  onClose();
                } catch {
                  // The caller has switched this row to its error phase; step
                  // out of the editor so that phase can render.
                  setOwnBullet(null);
                } finally {
                  setOwnSaving(false);
                }
              }}
            >
              {ownSaving ? "Adding…" : "Add this line"}
            </button>
            <button type="button" style={ghostBtn} disabled={ownSaving} onClick={() => setOwnBullet(null)}>
              Back
            </button>
          </div>
        </div>
      ) : state.phase === "loading" ? (
        <Skeleton />
      ) : state.phase === "error" ? (
        <div>
          <div style={label}>Something went wrong</div>
          <p style={{ margin: "2px 0 10px", fontSize: FS.small, color: "var(--text)" }}>{state.message}</p>
          <div style={{ display: "flex", gap: 8 }}>
            {/* A failure with no retry is a dead end wearing an apology. This
                phase covers transient causes — a provider hiccup, a filtered
                batch — and a second pass genuinely can succeed, so the way to
                try again has to be here, not back at the row's Fix button. */}
            {onTryFix ? (
              <button type="button" style={{ ...primaryBtn, background: "var(--accent)" }} onClick={onTryFix}>
                Try again
              </button>
            ) : null}
            {/* The writer being down is not a reason the user cannot add a
                line they already know they did. */}
            {canWriteOwn ? (
              <button type="button" style={ghostBtn} onClick={openOwnBullet}>
                Write it myself
              </button>
            ) : null}
            <button type="button" style={ghostBtn} onClick={onClose}>Close</button>
          </div>
        </div>
      ) : state.phase === "credential" ? (
        <div>
          <div style={label}>Add this to your education</div>
          <p style={{ margin: "2px 0 10px", fontSize: FS.small, lineHeight: 1.55, color: "var(--text)" }}>
            Your résumé already shows this — the scanner just isn&rsquo;t reading it in the
            posting&rsquo;s words. No rewrite of a work bullet can evidence a degree, so this goes
            in your Education section instead.
          </p>
          <p style={{ margin: "0 0 12px", fontSize: FS.small, lineHeight: 1.55, color: "var(--amber-ink, #b45309)" }}>
            Only add a credential you can actually prove. A degree is among the first things an
            employer verifies, so if you don&rsquo;t hold it, leave it off.
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
            <FieldInput label="Degree" value={eduDraft.degree} placeholder="Master&rsquo;s"
              onChange={(v) => setEduDraft({ ...eduDraft, degree: v })} />
            <FieldInput label="Field of study" value={eduDraft.field} placeholder="Computer Science"
              onChange={(v) => setEduDraft({ ...eduDraft, field: v })} />
            <FieldInput label="School" value={eduDraft.institution} placeholder="University name"
              onChange={(v) => setEduDraft({ ...eduDraft, institution: v })} />
            <FieldInput label="Year" value={eduDraft.year} placeholder="2024 (or Expected 2026)"
              onChange={(v) => setEduDraft({ ...eduDraft, year: v })} />
          </div>
          {eduDuplicate ? (
            <p style={{ margin: "0 0 10px", fontSize: FS.small, color: "var(--muted)" }}>
              This looks like it&rsquo;s already in your Education. You can still add it.
            </p>
          ) : null}
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <button
              type="button"
              style={{ ...primaryBtn, opacity: eduValid && !eduSaving ? 1 : 0.5,
                cursor: eduValid && !eduSaving ? "pointer" : "not-allowed" }}
              disabled={!eduValid || eduSaving}
              onClick={async () => {
                if (!eduValid || !onAddEducation) return;
                setEduSaving(true);
                try {
                  await onAddEducation(educationDraftToEntry(eduDraft));
                  onClose();
                } finally {
                  setEduSaving(false);
                }
              }}
            >
              {eduSaving ? "Adding…" : "Add to my résumé"}
            </button>
            <button type="button" style={ghostBtn} onClick={onIgnore}>Ignore</button>
          </div>
          {!onAddEducation ? (
            <p style={{ margin: "8px 0 0", fontSize: FS.small, color: "var(--muted)" }}>
              Add it in your Education section, written the way the posting does:{" "}
              <strong>&ldquo;{item.name}&rdquo;</strong>.
            </p>
          ) : null}
        </div>
      ) : state.phase === "info" ? (
        <div>
          <div style={label}>Worth knowing</div>
          <p style={{ margin: "2px 0 10px", fontSize: FS.small, lineHeight: 1.55, color: "var(--text)" }}>
            &ldquo;{item.name}&rdquo; is context from the posting rather than a specific tool or
            hard requirement. Forcing it into a bullet can read as keyword stuffing. If you&rsquo;ve
            genuinely worked in that area, a fix can weave it in honestly; otherwise it&rsquo;s safe
            to ignore.
          </p>
          <div style={{ display: "flex", gap: 8 }}>
            {onTryFix ? (
              <button
                type="button"
                style={{ ...primaryBtn, background: "var(--accent)" }}
                onClick={onTryFix}
              >
                Try a fix
              </button>
            ) : null}
            <button type="button" style={ghostBtn} onClick={onIgnore}>Ignore</button>
          </div>
        </div>
      ) : suggestions.length === 0 ? (
        <div>
          {/* An empty result is OUR shortfall until something proves otherwise.
           *
           * This used to read "Nothing honest to write — your résumé doesn't
           * have work this can be written from." That is a verdict about the
           * candidate, and the thing that usually produced it was not the
           * candidate: production logs show the model writing usable rewrites
           * and our validators dropping every one (`all_filtered`), and a
           * single model pass coming back empty (`none_proposed`) is one
           * sample, not a finding.
           *
           * The second version owned the miss but still ended the row: Try
           * again, Ignore, Close. The user is the one person who knows what
           * they did, and the state took nothing from them. Now it asks. Facts
           * and tools they vouch for go back to the writer as provenance; a
           * steering line goes with them; and if they would rather, the line
           * is theirs to write under the role they pick. The row never ends
           * in a dash. */}
          <div style={label}>We couldn&rsquo;t write this one</div>
          <p style={{ margin: "2px 0 10px", fontSize: FS.small, lineHeight: 1.55, color: "var(--text)" }}>
            That&rsquo;s a miss on our side, not a verdict on your experience. We only write from
            what your résumé already says, and it doesn&rsquo;t say enough about this. If you&rsquo;ve
            done the work, a sentence from you is all it takes. Tools you name land in Skills too.
          </p>
          <div style={{ display: "grid", gap: 8 }}>
            <label style={fieldLabel}>
              Where did you do this?
              {roles.length > 0 ? (
                <select
                  value={facts.where}
                  onChange={(e) => setFact("where", e.target.value)}
                  style={{ ...fieldStyle, resize: "none", minHeight: 44 }}
                >
                  <option value="">Pick a role</option>
                  {roles.map((r) => (
                    <option key={r.path} value={r.label}>{r.label}</option>
                  ))}
                </select>
              ) : (
                <textarea
                  value={facts.where}
                  rows={1}
                  maxLength={FACT_FIELD_MAX}
                  onChange={(e) => setFact("where", e.target.value)}
                  style={fieldStyle}
                />
              )}
            </label>
            <label style={fieldLabel}>
              What did you do?
              <textarea
                value={facts.what}
                rows={2}
                maxLength={FACT_FIELD_MAX}
                required
                placeholder={`Set up ${item.name} for…`}
                onChange={(e) => setFact("what", e.target.value)}
                style={fieldStyle}
              />
            </label>
            <ToolsAndSteerFields
              toolsRaw={toolsRaw}
              steer={guidance.steer}
              onTools={setToolsRaw}
              onSteer={(v) => setGuidance({ ...guidance, steer: v })}
            />
            <label style={fieldLabel}>
              What changed? (optional, a number lands harder)
              <textarea
                value={facts.outcome}
                rows={1}
                maxLength={FACT_FIELD_MAX}
                onChange={(e) => setFact("outcome", e.target.value)}
                style={fieldStyle}
              />
            </label>
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
            {(() => {
              const g = fullGuidance();
              const hasInput = !guidanceIsEmpty(g);
              const rewrite = onRewriteWithGuidance
                ?? (onRewriteWithFacts ? (gg: FixGuidance) => { if (gg.facts) onRewriteWithFacts(gg.facts); } : null);
              return rewrite ? (
                <button
                  type="button"
                  style={{ ...primaryBtn, background: "var(--accent)", opacity: hasInput ? 1 : 0.5 }}
                  disabled={!hasInput}
                  onClick={() => rewrite(g)}
                >
                  Write it from this
                </button>
              ) : null;
            })()}
            {canWriteOwn ? (
              <button type="button" style={ghostBtn} onClick={openOwnBullet}>
                Write it myself
              </button>
            ) : null}
            {onTryFix ? (
              <button type="button" style={ghostBtn} onClick={onTryFix}>
                Try again as is
              </button>
            ) : null}
            {/* When no bullet weave came back, the Skills line is the honest
                fallback for a bare keyword: it counts the same to a scanner
                and forces no sentence around it. */}
            {canAddSkill ? (
              <button type="button" style={ghostBtn} onClick={addToSkills}>
                Add to Skills instead
              </button>
            ) : null}
            <button type="button" style={ghostBtn} onClick={onIgnore}>Ignore</button>
          </div>
          {skillNote ? (
            <p style={{ margin: "8px 0 0", fontSize: FS.caption, color: "var(--muted)" }}>{skillNote}</p>
          ) : null}
        </div>
      ) : editText !== null && current ? (
        <div>
          <div style={label}>Your version</div>
          <textarea
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
            aria-label="Edit the suggestion"
            style={{
              width: "100%",
              minHeight: 74,
              font: `inherit`,
              fontSize: FS.small,
              lineHeight: 1.5,
              color: "var(--text)",
              background: "var(--card)",
              border: "1px solid var(--accent)",
              borderRadius: 8,
              padding: 8,
              resize: "vertical",
              boxSizing: "border-box",
            }}
          />
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <button
              type="button"
              style={{ ...primaryBtn, opacity: applying ? 0.6 : 1 }}
              disabled={applying}
              onClick={() => applySuggestion(current, editText)}
            >
              {applying ? "Adding…" : "Add your version"}
            </button>
            <button type="button" style={ghostBtn} onClick={() => setEditText(null)}>Back</button>
          </div>
        </div>
      ) : correction && draft ? (
        /* The correct-it path, reached by choice from the results — never a
           gate. Submitting a CHANGED fact re-runs the rewrite grounded in the
           user's own words; an unchanged form just closes. */
        <div>
          <div style={label}>Correct the details</div>
          <div style={{ marginTop: 6, display: "grid", gap: 8 }}>
            {([
              ["where", "Where did you do this?", false],
              ["what", "What did you do?", true],
              ["outcome", "What changed? (optional, a number lands harder)", false],
            ] as const).map(([key, lbl, required]) => (
              <label key={key} style={{ display: "block", fontSize: FS.caption, color: "var(--muted)" }}>
                {lbl}
                <textarea
                  value={correction[key]}
                  maxLength={FACT_FIELD_MAX}
                  rows={key === "where" ? 1 : 2}
                  required={required}
                  onChange={(e) => setCorrection({ ...correction, [key]: e.target.value })}
                  style={fieldStyle}
                />
              </label>
            ))}
            <ToolsAndSteerFields
              toolsRaw={toolsRaw}
              steer={guidance.steer}
              onTools={setToolsRaw}
              onSteer={(v) => setGuidance({ ...guidance, steer: v })}
            />
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
            <button
              type="button"
              style={primaryBtn}
              onClick={() => {
                // Only spend a call when the user actually changed something.
                const tools = parseToolList(toolsRaw);
                const steer = guidance.steer.trim();
                const changed = factDiffersFromDraft(draft, correction) || tools.length > 0 || steer;
                if (changed) {
                  if (onRewriteWithGuidance) {
                    onRewriteWithGuidance({ facts: correction, tools, steer });
                  } else if (onRewriteWithFacts) {
                    onRewriteWithFacts(correction);
                  }
                }
                setCorrection(null);
              }}
            >
              Use this and rewrite
            </button>
            <button type="button" style={ghostBtn} onClick={() => setCorrection(null)}>
              Back
            </button>
          </div>
        </div>
      ) : current ? (
        <div>
          {current.original.trim() ? (
            <>
              <div style={label}>{isSummarySuggestion(current) ? "Your summary" : "Your bullet"}</div>
              <div style={{ fontSize: FS.small, color: "var(--muted)", lineHeight: 1.5 }}>{current.original}</div>
              {canCorrect ? (
                <div style={{ fontSize: FS.caption, marginTop: 4 }}>
                  <button
                    type="button"
                    onClick={() => setCorrection({ ...draft! })}
                    style={{
                      border: 0, background: "none", padding: 0, cursor: "pointer",
                      color: "var(--accent-ink, #0559c7)", font: "inherit",
                      textDecoration: "underline", textUnderlineOffset: 3,
                    }}
                  >
                    Not quite? Correct the details
                  </button>
                </div>
              ) : null}
            </>
          ) : (
            <div style={label}>New line</div>
          )}
          <div style={{ ...label, marginTop: 10 }}>
            {suggestions.length > 1 ? "Pick a version" : "Suggested"}
          </div>
          {suggestions.map((s, i) => {
            const sel = i === Math.min(chosen, suggestions.length - 1);
            return (
              <div
                key={s.id || i}
                role={suggestions.length > 1 ? "radio" : undefined}
                aria-checked={suggestions.length > 1 ? sel : undefined}
                tabIndex={suggestions.length > 1 ? 0 : undefined}
                onClick={() => setChosen(i)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setChosen(i); }}
                style={{
                  border: `1px solid ${sel ? "var(--accent)" : "var(--border)"}`,
                  borderRadius: 9,
                  background: sel ? "var(--accent-bg, rgba(9,105,218,0.11))" : "var(--card)",
                  padding: "9px 11px",
                  marginTop: 8,
                  cursor: suggestions.length > 1 ? "pointer" : "default",
                  fontSize: FS.body,
                  lineHeight: 1.55,
                }}
              >
                {suggestions.length > 1 || s.risk_level === "high" || s.risk_level === "medium" ? (
                  <span
                    style={{
                      display: "flex",
                      alignItems: "baseline",
                      justifyContent: "space-between",
                      gap: 8,
                      fontSize: FS.micro,
                      fontWeight: FW.bold,
                      letterSpacing: "0.05em",
                      textTransform: "uppercase",
                      color: sel ? "var(--accent)" : "var(--muted)",
                      marginBottom: 3,
                    }}
                  >
                    <span>{s.section || `Option ${i + 1}`}</span>
                    {/* The server's risk ladder, same vocabulary as the legacy
                      * card: high = "High risk", medium = "Review". Without
                      * this, aggressive mode's ship-instead-of-drop design
                      * shows unevidenced-tech splices looking exactly like
                      * clean fixes. */}
                    {s.risk_level === "high" ? (
                      <span style={{ color: "var(--red-ink, #b42318)", whiteSpace: "nowrap" }}>High risk</span>
                    ) : s.risk_level === "medium" ? (
                      <span style={{ color: "var(--amber-ink, #b45309)", whiteSpace: "nowrap" }}>Review</span>
                    ) : null}
                  </span>
                ) : null}
                <SuggestedText s={s} />
              </div>
            );
          })}
          {current.reason ? (
            <div style={{ fontSize: FS.caption, color: "var(--muted)", marginTop: 9 }}>
              ↳ {current.reason}
            </div>
          ) : null}
          {/* Name the exact words that ride on the user's word, protector-voice
            * (HOUSE RULE: this speaks for the user's interests, not the
            * product's rulebook). The server sends these precisely so a
            * blanket badge doesn't have to do the explaining. */}
          {unverifiedWords(current).length > 0 ? (
            <div
              data-testid="unverified-terms"
              style={{
                fontSize: FS.caption,
                color: current.risk_level === "high" ? "var(--red-ink, #b42318)" : "var(--amber-ink, #b45309)",
                lineHeight: 1.5,
                marginTop: 6,
              }}
            >
              Your résumé doesn&rsquo;t back <strong>{unverifiedWords(current).join(", ")}</strong> anywhere
              else, so this version rides on your word. Add it only if the work is real; interviewers ask.
            </div>
          ) : null}
          {/* What this specific rewrite does to the number, before committing.
           *
           * Applying used to be a leap: the row went green, the scoreboard
           * moved later, and nothing connected the two — so a fix that changed
           * nothing looked identical to one that mattered. This is a recount
           * of exactly this text through the same endpoint the scoreboard
           * uses, which is why it can say "no change" and be believed.
           *
           * It renders nothing while loading and nothing on failure. A missing
           * line is honest; a stale or invented one is not, and this sits
           * directly above the button that writes to someone's résumé. */}
          {current.suggested_role?.trim() ? (
            <label
              data-testid="role-title-offer"
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: 8,
                marginTop: 10,
                fontSize: FS.small,
                color: "var(--text)",
                lineHeight: 1.45,
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                checked={keepRoleTitle}
                onChange={(e) => setKeepRoleTitle(e.target.checked)}
                style={{ marginTop: 3 }}
              />
              <span>
                Also retitle this role
                {current.original_role ? ` from ${current.original_role}` : ""}
                {" "}to {current.suggested_role}
                {current.employer ? ` at ${current.employer}` : ""}. Tick this
                only if it is the same job and you can defend the title.
              </span>
            </label>
          ) : null}
          {shownDelta ? (
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 9, flexWrap: "wrap" }}>
              <span style={{ fontSize: FS.small, fontWeight: FW.bold, color: "var(--text)" }}>
                {shownDelta.before}%{" "}
                <span aria-hidden style={{ color: "var(--muted)" }}>→</span>{" "}
                <span
                  style={{
                    color:
                      shownDelta.after > shownDelta.before
                        ? "var(--green-ink, #16a34a)"
                        : shownDelta.after < shownDelta.before
                          ? "var(--red-ink, #b42318)"
                          : "var(--muted)",
                  }}
                >
                  {shownDelta.after}%
                </span>
              </span>
              <span style={{ fontSize: FS.caption, color: "var(--muted)" }}>
                {shownDelta.after === shownDelta.before
                  // Saying so out loud beats an unexplained equal pair. A
                  // rewrite can be worth applying for a human reader and move
                  // the keyword match not at all, and pretending otherwise is
                  // how the scoreboard lost trust in the first place.
                  ? "keyword recount · no change to the match"
                  : "keyword recount · free, not an estimate"}
              </span>
            </div>
          ) : null}
          <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
            <button
              type="button"
              style={{ ...primaryBtn, opacity: applying ? 0.6 : 1 }}
              disabled={applying}
              onClick={() => applySuggestion(current, null)}
            >
              {applying ? "Adding…" : "Add to résumé"}
            </button>
            <button
              type="button"
              style={ghostBtn}
              disabled={applying}
              onClick={() => setEditText(current.suggested)}
            >
              Edit first
            </button>
            {canAddSkill ? (
              <button type="button" style={ghostBtn} disabled={applying} onClick={addToSkills}>
                Add to Skills instead
              </button>
            ) : null}
            <button type="button" style={ghostBtn} disabled={applying} onClick={onIgnore}>
              Ignore
            </button>
          </div>
          {skillNote ? (
            <p style={{ margin: "8px 0 0", fontSize: FS.caption, color: "var(--muted)" }}>{skillNote}</p>
          ) : null}
        </div>
      ) : null}

      <style>{`
        .rn-fix-skel {
          height: 12px; border-radius: 6px; margin: 6px 0;
          background: linear-gradient(90deg,
            var(--surface-2, rgba(127,127,127,0.12)) 25%,
            var(--border) 50%,
            var(--surface-2, rgba(127,127,127,0.12)) 75%);
          background-size: 200% 100%;
          animation: rnFixShim 1.1s linear infinite;
        }
        @keyframes rnFixShim { to { background-position: -200% 0; } }
        @media (prefers-reduced-motion: reduce) { .rn-fix-skel { animation: none; } }
      `}</style>
    </div>
  );
}
