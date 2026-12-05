/**
 * Ghost-job label and facts on a job card and in the job details block.
 *
 * Nothing renders when the API sent nothing to say: no "fresh" or "verified"
 * badge stands in for a missing label, because a missing label is not a claim
 * that the job is real.
 */
import { GHOST_LABEL, ghostFacts, ghostTone, type GhostSignals } from "@/lib/ghostJob";

export function GhostChip({ ghost }: { ghost?: GhostSignals | null }) {
  const tone = ghostTone(ghost?.level ?? null);
  if (!ghost?.level || !tone) return null;
  const facts = ghostFacts(ghost);
  return (
    <span
      data-ghost-level={ghost.level}
      title={facts.length ? facts.join(" · ") : undefined}
      style={{
        display: "inline-flex", alignItems: "center", padding: "2px 8px", borderRadius: 6,
        fontSize: 11, fontWeight: 600, lineHeight: 1.5,
        background: tone.bg, color: tone.ink,
      }}
    >
      {GHOST_LABEL[ghost.level]}
    </span>
  );
}

/** The plain facts under a card's company line, e.g. "Open 4+ months · Reposted 3 times since Aug 5". */
export function GhostFactsLine({ ghost }: { ghost?: GhostSignals | null }) {
  const facts = ghostFacts(ghost);
  if (!facts.length) return null;
  return (
    <div data-ghost-facts style={{ fontSize: 12, color: "var(--muted)", marginTop: 4 }}>
      {facts.join(" · ")}
    </div>
  );
}

/** The "Job activity" row's content in the job details block. */
export function GhostDetail({ ghost }: { ghost?: GhostSignals | null }) {
  const facts = ghostFacts(ghost);
  if (!facts.length && !ghost?.level) return null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "flex-start" }}>
      <GhostChip ghost={ghost} />
      {facts.length > 0 && (
        <span style={{ fontSize: 13, color: "var(--text)" }}>{facts.join(" · ")}</span>
      )}
      <span style={{ fontSize: 12, color: "var(--muted)" }}>
        From our own records of this listing, which start when we first saw it.
        Worth asking the recruiter whether the role is still open.
      </span>
    </div>
  );
}
