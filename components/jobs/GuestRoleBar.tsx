"use client";

/**
 * "What role are you looking for?" — the one question a signed-out visitor is
 * asked on the jobs page. It sits above the feed, never in front of it: the
 * jobs below stay visible and clickable whether or not it is answered.
 */
import { useState, type CSSProperties } from "react";
import { guestRoleChips } from "@/lib/guestRoleBar";

export default function GuestRoleBar({
  currentRole,
  onPick,
  isMobile = false,
}: {
  /** The role the feed is narrowed to now, or "" for none. */
  currentRole: string;
  /** Called with the chosen role text; "" clears it. */
  onPick: (role: string) => void;
  isMobile?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState(!currentRole);
  const chips = guestRoleChips(query);

  const pick = (role: string) => {
    onPick(role);
    setQuery("");
    setEditing(!role.trim());
  };

  if (currentRole && !editing) {
    return (
      <section
        aria-label="Role"
        style={{
          margin: "16px 0 4px", padding: "10px 14px", borderRadius: 12,
          border: "1px solid var(--border)", background: "var(--surface)",
          display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap",
        }}
      >
        <span style={{ fontSize: 14, color: "var(--muted)" }}>
          Showing jobs for <strong style={{ color: "var(--text)" }}>{currentRole}</strong>
        </span>
        <span style={{ display: "flex", gap: 6, marginLeft: "auto" }}>
          <button type="button" onClick={() => setEditing(true)} style={LINK}>Change</button>
          <button type="button" onClick={() => pick("")} style={LINK}>Show all jobs</button>
        </span>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="guest-role-q"
      style={{
        margin: "16px 0 4px", padding: isMobile ? "14px" : "16px 18px", borderRadius: 12,
        border: "1px solid var(--border)", background: "var(--surface)",
      }}
    >
      <label id="guest-role-q" htmlFor="guest-role-input" style={{ display: "block", fontSize: 15, fontWeight: 700, color: "var(--text)" }}>
        What role are you looking for?
      </label>
      <form
        onSubmit={(e) => { e.preventDefault(); if (query.trim()) pick(query); }}
        style={{ display: "flex", gap: 8, marginTop: 10 }}
      >
        <input
          id="guest-role-input"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="e.g. Data analyst, nurse, product designer"
          autoComplete="off"
          style={{
            flex: "1 1 auto", minWidth: 0, height: 44, padding: "0 12px", borderRadius: 8,
            border: "1px solid var(--border)", background: "var(--bg)", color: "var(--text)",
            fontSize: isMobile ? 16 : 14,
          }}
        />
        <button
          type="submit"
          disabled={!query.trim()}
          style={{
            height: 44, padding: "0 16px", borderRadius: 8, border: "none", flexShrink: 0,
            background: "var(--accent)", color: "var(--on-fill)", fontSize: 14, fontWeight: 600,
            cursor: query.trim() ? "pointer" : "default", opacity: query.trim() ? 1 : 0.55,
          }}
        >
          Show jobs
        </button>
      </form>
      {chips.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }} aria-label={query.trim() ? "Matching roles" : "Popular roles"}>
          {chips.map((label) => (
            <button
              key={label}
              type="button"
              onClick={() => pick(label)}
              style={{
                minHeight: 32, padding: "4px 12px", borderRadius: 999, fontSize: 13,
                border: "1px solid var(--border)", background: "var(--surface2)", color: "var(--text)", cursor: "pointer",
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

const LINK: CSSProperties = {
  border: "none", background: "none", padding: "6px 4px", fontSize: 13, fontWeight: 600,
  color: "var(--accent-ink)", cursor: "pointer",
};
