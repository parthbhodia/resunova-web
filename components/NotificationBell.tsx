"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  persistDismissedNotice,
  relativeTime,
  subscribeNotificationFeed,
  REFERRAL_ITEM_PREFIX,
  type AppNotification,
  type NotificationKind,
} from "@/lib/productNotices";

/**
 * What KIND of thing a row is, at a glance.
 *
 * ⚠️ NEITHER TINT CARRIES VALENCE, and the referral one is why this is not
 * green. A green chip reads as good news, and "Referral declined" is one of
 * the rows that would wear it — the worst news in the product with a reassuring
 * glyph beside it. Red is out for the mirror reason. So: the accent tint for
 * the product's own voice, a neutral chip for everything about a referral, and
 * the row's TITLE keeps saying which way it went.
 *
 * `--accent-bg`/`--accent-ink` is a designed tint-and-ink pair and passes AA by
 * construction. `bg-muted`/`text-foreground` is the maximal-contrast neutral;
 * `text-muted-foreground` on `bg-muted` would be the --dim-on---surface2 trap
 * this repo has already shipped once.
 */
const KIND_CHIP: Record<NotificationKind, { wrap: string; icon: ReactNode }> = {
  announcement: {
    wrap: "bg-[var(--accent-bg)] text-[var(--accent-ink)]",
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M3 11l18-7-7 18-2.5-8L3 11Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      </svg>
    ),
  },
  referral: {
    wrap: "bg-muted text-foreground",
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="8" r="3.2" stroke="currentColor" strokeWidth="1.8" />
        <path d="M5 19a7 7 0 0 1 14 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    ),
  },
};

/**
 * How much of the viewport's top-right corner the fixed bell occupies, plus a
 * gap. Any surface that puts its own control up there must keep clear of it.
 *
 * ⚠️ THIS EXISTS BECAUSE A FIXED OVERLAY RESERVES NO SPACE. The bell floats
 * over every signed-in view at `top-4 right-5`, so a page is free to lay a
 * control out underneath it and nothing complains at build time — the two only
 * meet on screen. Reported from the split-view jobs page, where the detail
 * pane's "✕ Close" sat ~22px from the right edge and the bell covered about
 * 39px of it.
 *
 * 17.5px offset (`right-5`, against this app's 14px root) + 44px button + an
 * 8px gap. Deliberately the FULL distance from the viewport edge rather than
 * the remainder after some ancestor's padding: a consumer that subtracts its
 * own container padding gets a number that silently goes wrong the next time
 * that padding changes. Over-reserving costs a few pixels; under-reserving
 * puts a control back under the bell.
 */
export const NOTIFICATION_BELL_SAFE_PX = 70;

function BellIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M6.5 9.5a5.5 5.5 0 0 1 11 0c0 4.2 1.2 5.8 1.8 6.4H4.7c.6-.6 1.8-2.2 1.8-6.4Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path d="M10 18.5a2 2 0 0 0 4 0" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    </svg>
  );
}

/** Top-of-app notification icon. Parent renders this only for a signed-in user. */
export function NotificationBell() {
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [count, setCount] = useState(0);
  // What the open panel lists. Opening the bell marks its notices as read,
  // which takes them out of the live feed; without this copy the row would
  // vanish from under the person the moment they opened the panel to read it.
  const [shown, setShown] = useState<AppNotification[] | null>(null);
  // How many were new when the panel was opened. The panel's own header keeps
  // saying so while it is open; only the badge on the button clears.
  const [shownCount, setShownCount] = useState(0);
  // Rows the person has already looked at by opening the bell. The badge
  // counts only what arrived since, so opening the bell clears it. Before
  // this, the number stayed until each row was clicked through, which read as
  // a bell that does nothing.
  const [seenIds, setSeenIds] = useState<readonly string[]>([]);

  useEffect(() => subscribeNotificationFeed((feed) => {
    setItems(feed.items);
    setCount(feed.count);
  }), []);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const toggle = () => {
    if (open) {
      setOpen(false);
      setShown(null);
      return;
    }
    setShown(items);
    setShownCount(items.some((item) => !seenIds.includes(item.id)) ? count : 0);
    setSeenIds((prev) => Array.from(new Set([...prev, ...items.map((item) => item.id)])));
    setOpen(true);
    for (const item of items) {
      // Referral rows clear when the referrals inbox is opened, not here, so
      // only the product's own notices are written as read.
      if (item.id.startsWith(REFERRAL_ITEM_PREFIX)) continue;
      void persistDismissedNotice(item.id);
      window.dispatchEvent(new CustomEvent("rn:dismiss-notice", { detail: item.id }));
    }
  };

  const openItem = (item: AppNotification) => {
    setOpen(false);
    setShown(null);
    // Referral rows are transient — they clear when the inbox is opened, not
    // by dismissal. ⚠️ This was an equality check against two fixed ids; the
    // per-row ids would have fallen through it and written every referral
    // into the user's dismissed_notices jsonb permanently.
    if (!item.id.startsWith(REFERRAL_ITEM_PREFIX)) {
      void persistDismissedNotice(item.id);
      window.dispatchEvent(new CustomEvent("rn:dismiss-notice", { detail: item.id }));
    }
    router.push(item.href);
  };

  const listed = open && shown ? shown : items;
  const hasUnseen = items.some((item) => !seenIds.includes(item.id));
  const unread = hasUnseen ? count : 0;
  const label = unread > 0 ? `Notifications, ${unread} new` : "Notifications";
  const badge = unread > 99 ? "99+" : String(unread);

  return (
    <div ref={rootRef} className="fixed top-3 right-3 z-[70] md:top-4 md:right-5">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={toggle}
        /*
          ⚠️ TWO FIXES HERE, BOTH MEASURED.

          `border-border`, not `border-black/10`. That was a hardcoded black
          hairline in BOTH themes: on a dark card it is black on near-black,
          i.e. the border is there and nobody can see it. Same class as the
          #fff-on-accent pairing DESIGN.md invariant 7 forbids, but quieter,
          because a border nobody can see reads as a flat-looking component
          rather than as a mistake.

          size-[44px], not size-11. `html, body { font-size: 14px }` makes every
          rem utility 12.5% small, so size-11 rendered 38.5px — under the hit
          floor this repo holds elsewhere, on a control that floats over the
          whole app on touch.
        */
        className="relative flex size-[44px] items-center justify-center rounded-full border border-border bg-card text-foreground shadow-[var(--md-elevation-2)]"
      >
        <BellIcon />
        {unread > 0 ? (
          <span
            aria-hidden
            /*
              ⚠️ `--red-ink` + `--on-fill`, not #ef4444 + white. White on
              #ef4444 measures 3.76:1, and 10px bold is not large text, so the
              AA bar is 4.5. The token pair is 8.31:1 light and 10.03:1 dark,
              because `--on-fill` exists precisely to be legible on a solid
              hue fill in either theme.
            */
            className="absolute -top-1 -right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--red-ink)] px-1 text-[10px] font-bold leading-none text-[var(--on-fill)]"
          >
            {badge}
          </span>
        ) : null}
      </button>
      {open ? (
        <div
          role="menu"
          aria-label="Notifications"
          /*
            320px, up from 20rem (= 280px here, not the 320 that unit looks
            like). This is NOT a widening: the kind chip and its gap take 39px,
            so at 280px the text column would have come out NARROWER than it is
            today. Measured — text was 280 − 21 padding = 259px, and is now
            320 − 21 − 28 − 11 = 260px. The chip is paid for by the frame.

            `border-border` for the same reason as the button above.
          */
          className="absolute top-12 right-0 w-[min(320px,calc(100vw-1.5rem))] overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-[var(--md-elevation-4)]"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border/70 px-3 py-2 text-[13px] font-semibold">
            <span>Notifications</span>
            {shownCount > 0 ? (
              <span className="rounded-full bg-[var(--accent-bg)] px-2 py-[3px] text-[11px] font-bold text-[var(--accent-ink)]">
                {shownCount > 99 ? "99+" : shownCount} new
              </span>
            ) : null}
          </div>
          {listed.length === 0 ? (
            <p className="px-3 py-4 text-[13px] text-muted-foreground">You&apos;re all caught up.</p>
          ) : (
            <ul className="max-h-80 overflow-y-auto">
              {listed.map((item) => {
                const chip = KIND_CHIP[item.kind] ?? KIND_CHIP.referral;
                const when = relativeTime(item.at);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => openItem(item)}
                      className="flex min-h-[44px] w-full items-start gap-[11px] px-3 py-3 text-left hover:bg-muted/60"
                    >
                      <span
                        aria-hidden
                        className={`mt-[2px] flex size-[28px] shrink-0 items-center justify-center rounded-[8px] ${chip.wrap}`}
                      >
                        {chip.icon}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[14px] font-semibold">{item.title}</span>
                        <span className="mt-0.5 block text-[12px] leading-snug text-muted-foreground">{item.body}</span>
                        {/*
                          Rendered ONLY when the row has a real time. A notice
                          written in code and the rewards row (which stands for
                          N awards) have none, and inventing one is the one
                          thing on a notification that must not be made up.
                        */}
                        {when ? (
                          <span className="mt-1 block text-[11px] text-muted-foreground">{when}</span>
                        ) : null}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
