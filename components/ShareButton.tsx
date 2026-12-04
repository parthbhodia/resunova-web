"use client";

/**
 * ShareButton — mints a public shortlink for a resume PDF and shows it in a
 * popover with Copy + Open + Revoke actions.
 *
 * The actual PDF is hosted on Supabase Storage (see resume_gui/storage.py);
 * the shortid only proxies through resunova.io/r/?id=<id> so the user has a
 * pretty link to share AND a kill-switch (revoke) without having to delete
 * the underlying PDF.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { createPortal } from "react-dom";
import { parseJsonOrThrow } from "@/lib/utils";
import { apiFetch } from "@/lib/apiClient";

const POPOVER_W = 320;
const POPOVER_Z = 10000;

interface ShareResp {
  shortid?: string;
  pdf_url?: string;
  views?:   number;
  reused?:  boolean;
  /** Backend may send a string or structured validation payload — never pass raw objects to `new Error()`. */
  error?: unknown;
}

/** Avoid `new Error(object)` → message `"[object Object]"` in the share popover. */
function toUserFacingShareError(x: unknown): string {
  if (x == null || x === "") return "";
  if (typeof x === "string") return x;
  if (typeof x === "number" || typeof x === "boolean") return String(x);
  if (Array.isArray(x)) {
    const parts = x.map(toUserFacingShareError).filter(Boolean);
    return parts.length ? parts.join("; ") : "";
  }
  if (typeof x === "object") {
    const o = x as Record<string, unknown>;
    if (typeof o.detail === "string") return o.detail;
    if (Array.isArray(o.detail)) return toUserFacingShareError(o.detail);
    if (typeof o.message === "string") return o.message;
    if (typeof o.error === "string") return o.error;
    try {
      return JSON.stringify(x);
    } catch {
      return "Request failed.";
    }
  }
  return String(x);
}

export default function ShareButton({ folder, pdfUrl, userId, ensureLibraryRow, renderHtml, wrapperStyle, triggerStyle }: {
  folder: string;
  pdfUrl: string | null;
  userId: string | null;
  /**
   * For an item with no hosted PDF: the page to share, as an export document.
   * The API renders it to a PDF, stores it and links that.
   */
  renderHtml?: () => Promise<string>;
  /** If /api/share returns “not saved yet”, run this once then retry (library upsert race). */
  ensureLibraryRow?: () => Promise<void>;
  /** Layout of the anchor, e.g. a flex share when it sits in a row of actions. */
  wrapperStyle?: CSSProperties;
  /** Merged over the trigger's own look so it can match neighbouring buttons. */
  triggerStyle?: CSSProperties;
}) {
  const [open,    setOpen]    = useState(false);
  const [loading, setLoading] = useState(false);
  const [rendering, setRendering] = useState(false);
  const [error,   setError]   = useState<string | null>(null);
  const [shortid, setShortid] = useState<string | null>(null);
  const [copied,  setCopied]  = useState(false);
  const [popoverPos, setPopoverPos] = useState({ top: 0, left: 0 });
  const anchorRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const updatePopoverPosition = useCallback(() => {
    const el = anchorRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pad = 8;
    let left = rect.right - POPOVER_W;
    left = Math.max(pad, Math.min(left, window.innerWidth - POPOVER_W - pad));
    setPopoverPos({ top: rect.bottom + 6, left });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePopoverPosition();
    const ro = new ResizeObserver(updatePopoverPosition);
    const ae = anchorRef.current;
    if (ae) ro.observe(ae);
    window.addEventListener("scroll", updatePopoverPosition, true);
    window.addEventListener("resize", updatePopoverPosition);
    return () => {
      ro.disconnect();
      window.removeEventListener("scroll", updatePopoverPosition, true);
      window.removeEventListener("resize", updatePopoverPosition);
    };
  }, [open, updatePopoverPosition]);

  useEffect(() => {
    if (!open) return;
    function onDocClick(e: MouseEvent) {
      const t = e.target as Node;
      if (anchorRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  const onClick = async () => {
    if (open) { setOpen(false); return; }
    setOpen(true);
    if (shortid || loading) return;
    if (!userId) { setError("Sign in to share."); return; }
    setLoading(true);
    setError(null);
    try {
      let html: string | undefined;
      if (!pdfUrl && renderHtml) {
        setRendering(true);
        html = await renderHtml();
      }
      const postShare = () =>
        apiFetch(`/api/share/${encodeURIComponent(folder)}`, {
          method:  "POST",
          headers: { "Content-Type": "application/json" },
          body:    JSON.stringify({ user_id: userId, pdf_url: pdfUrl ?? "", ...(html ? { html } : {}) }),
        });
      let resp = await postShare();
      let json = await parseJsonOrThrow<ShareResp>(resp);
      const errMsg = toUserFacingShareError(json.error).toLowerCase();
      const needsSync =
        (!resp.ok || !json.shortid) &&
        ensureLibraryRow &&
        (errMsg.includes("not saved") || errMsg.includes("not in your library"));
      if (needsSync) {
        await ensureLibraryRow();
        resp = await postShare();
        json = await parseJsonOrThrow<ShareResp>(resp);
      }
      if (!resp.ok || !json.shortid) {
        const msg = toUserFacingShareError(json.error) || "Share failed.";
        throw new Error(msg);
      }
      // An API from before rendered shares ignores the page and would hand
      // back a link to no PDF. Refuse it rather than show a link to nothing.
      if (html && !(typeof json.pdf_url === "string" && json.pdf_url.trim())) {
        throw new Error("Sharing this item needs a server update that hasn't shipped yet.");
      }
      const sid = typeof json.shortid === "string" ? json.shortid : "";
      if (!sid) throw new Error("Share response missing link id.");
      setShortid(sid);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
      setRendering(false);
    }
  };

  // Static-export forces a query-param route — see web/app/r/page.tsx for why.
  const shareUrl = shortid
    ? (typeof window !== "undefined" ? `${window.location.origin}/r/?id=${shortid}` : `/r/?id=${shortid}`)
    : "";

  const onCopy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      setError("Couldn't copy — select and copy manually.");
    }
  };

  const onRevoke = async () => {
    if (!shortid || !userId) return;
    if (!confirm("Revoke this share link? Anyone with the URL will see a 'link revoked' page.")) return;
    setLoading(true);
    try {
      const resp = await apiFetch(`/api/share/${encodeURIComponent(shortid)}`, {
        method:  "DELETE",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ user_id: userId }),
      });
      if (!resp.ok) throw new Error("Revoke failed");
      setShortid(null);
      setOpen(false);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  const popoverPanel = (
    <div
      ref={menuRef}
      role="dialog"
      aria-label="Public share link"
      style={{
        position: "fixed",
        top: popoverPos.top,
        left: popoverPos.left,
        zIndex: POPOVER_Z,
        width: POPOVER_W,
        background: "var(--surface)", border: "1px solid var(--border)",
        borderRadius: 10, padding: 14,
        boxShadow: "0 8px 24px rgba(0,0,0,0.32)",
      }}
    >
      <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text)", letterSpacing: -0.2, marginBottom: 4 }}>
        Public share link
      </div>
      <div style={{ fontSize: 11, color: "var(--dim)", letterSpacing: -0.1, lineHeight: 1.45, marginBottom: 12 }}>
        Anyone with this URL can view the PDF. You can revoke any time.
      </div>

      {loading && !shortid && (
        <div style={{ fontSize: 12, color: "var(--dim)" }}>{rendering ? "Making a PDF and a link…" : "Generating link…"}</div>
      )}

      {error ? (
        <div style={{ fontSize: 11, color: "var(--red)", marginBottom: 8, lineHeight: 1.45, wordBreak: "break-word" }}>
          {toUserFacingShareError(error)}
        </div>
      ) : null}

      {shortid && (
        <>
          <div style={{
            display: "flex", alignItems: "center", gap: 6,
            background: "var(--surface2)", border: "1px solid var(--border)",
            borderRadius: 7, padding: "7px 10px", marginBottom: 10,
          }}>
            <input
              readOnly value={shareUrl}
              onFocus={e => e.currentTarget.select()}
              style={{
                flex: 1, fontSize: 12, color: "var(--text)",
                background: "transparent", border: "none", outline: "none",
                fontFamily: "monospace", letterSpacing: -0.2,
              }}
            />
            <button
              onClick={onCopy}
              style={{
                fontSize: 11, padding: "3px 9px",
                background: copied ? "var(--green)" : "var(--accent)",
                color: "#fff", border: "none", borderRadius: 5,
                cursor: "pointer", fontFamily: "inherit",
                transition: "background 0.15s",
              }}
            >{copied ? "Copied" : "Copy"}</button>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <a
              href={shareUrl} target="_blank" rel="noopener noreferrer"
              style={{
                flex: 1, textAlign: "center",
                fontSize: 11, padding: "6px 10px",
                background: "var(--surface2)", border: "1px solid var(--border)",
                borderRadius: 7, color: "var(--text)", textDecoration: "none",
                fontFamily: "inherit",
              }}>Open</a>
            <button
              onClick={onRevoke} disabled={loading}
              style={{
                flex: 1, fontSize: 11, padding: "6px 10px",
                background: "transparent", border: "1px solid var(--red)",
                borderRadius: 7, color: "var(--red)",
                cursor: loading ? "wait" : "pointer", fontFamily: "inherit",
              }}
            >Revoke</button>
          </div>
        </>
      )}
    </div>
  );

  // React bubbles events out of the portal through this tree, so without the
  // stops a click in the popover would also select the card hosting the button.
  return (
    <div
      ref={anchorRef}
      style={{ position: "relative", ...wrapperStyle }}
      onClick={e => e.stopPropagation()}
      onKeyDown={e => {
        e.stopPropagation();
        if (e.key === "Escape") setOpen(false);
      }}
    >
      <button
        type="button"
        onClick={onClick}
        title="Get a public share link"
        aria-expanded={open}
        aria-haspopup="dialog"
        style={{
          display: "flex", alignItems: "center", justifyContent: "center", gap: 7,
          padding: "9px 14px",
          background: "var(--surface2)", border: "1px solid var(--border)",
          borderRadius: 9, color: "var(--text)", cursor: "pointer",
          fontSize: 13, fontWeight: 500, letterSpacing: -0.3,
          whiteSpace: "nowrap", fontFamily: "inherit",
          ...triggerStyle,
        }}
      >
        <svg width="13" height="13" viewBox="0 0 13 13" fill="none" aria-hidden>
          <circle cx="3" cy="6.5" r="1.7" stroke="currentColor" strokeWidth="1.4" />
          <circle cx="10" cy="3"   r="1.7" stroke="currentColor" strokeWidth="1.4" />
          <circle cx="10" cy="10"  r="1.7" stroke="currentColor" strokeWidth="1.4" />
          <path d="M4.5 5.6 L8.5 3.7  M4.5 7.4 L8.5 9.3" stroke="currentColor" strokeWidth="1.4" />
        </svg>
        Share
      </button>

      {open && typeof document !== "undefined" && createPortal(popoverPanel, document.body)}
    </div>
  );
}
