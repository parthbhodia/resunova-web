/**
 * Closing a toast must not empty the bell.
 *
 * ⚠️ THE DEFECT THIS PINS, as reported from production. An admin posted an
 * announcement, saw its toast, closed it, and the bell was blank from then on.
 * The cause was that `dismissNotice` (the toast's X) called the identical
 * function the bell calls to dismiss an item, so one gesture meant two things.
 * Referrals already had the split (TOASTED_REFERRAL_KEY and friends);
 * announcements never got it.
 *
 * Toasted = stop interrupting me. Dismissed = take it out of my inbox.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import {
  DISMISSED_NOTICES_KEY,
  TOASTED_NOTICE_KEY,
  pendingProductNotice,
  pendingToastNotice,
  readToastedNoticeIds,
  rememberToastedNotice,
  type ProductNotice,
} from "@/lib/productNotices";

const ANNOUNCEMENT: ProductNotice = {
  id: "announcement:0da86e02",
  title: "Daily job alerts",
  body: "Turn on the daily email.",
  href: "/?view=jobs",
  cta: "Turn it on",
};

beforeEach(() => {
  window.localStorage.clear();
});

describe("the toast and the bell are different decisions", () => {
  it("keeps the notice in the bell after its toast has fired", () => {
    rememberToastedNotice(ANNOUNCEMENT.id);

    const bell = pendingProductNotice([], [ANNOUNCEMENT]);
    expect(bell?.id).toBe(ANNOUNCEMENT.id);

    // ...but it does not interrupt a second time.
    expect(pendingToastNotice(bell, readToastedNoticeIds())).toBeNull();
  });

  it("removes it everywhere once dismissed from the bell", () => {
    // NOT null: dismissing one notice correctly falls through to the next
    // undismissed one in PRODUCT_NOTICES. The claim is that THIS id is gone
    // from both surfaces, not that the queue is empty.
    const bell = pendingProductNotice([ANNOUNCEMENT.id], [ANNOUNCEMENT]);
    expect(bell?.id).not.toBe(ANNOUNCEMENT.id);
    expect(pendingToastNotice(bell, [])?.id).not.toBe(ANNOUNCEMENT.id);
  });

  it("shows the toast on a first sighting", () => {
    const bell = pendingProductNotice([], [ANNOUNCEMENT]);
    expect(pendingToastNotice(bell, readToastedNoticeIds())?.id).toBe(ANNOUNCEMENT.id);
  });

  it("writes toasted and dismissed to SEPARATE keys", () => {
    // One list doing two jobs is the whole bug. If these ever collapse back
    // into one key, closing a toast silently dismisses again.
    expect(TOASTED_NOTICE_KEY).not.toBe(DISMISSED_NOTICES_KEY);
    rememberToastedNotice(ANNOUNCEMENT.id);
    expect(readToastedNoticeIds()).toEqual([ANNOUNCEMENT.id]);
    expect(window.localStorage.getItem(DISMISSED_NOTICES_KEY)).toBeNull();
  });

  it("is local only, so being interrupted never travels to another device", () => {
    // Dismissal is persisted to user_profiles; "I already saw the toast" is a
    // property of this browser and deliberately is not.
    rememberToastedNotice(ANNOUNCEMENT.id);
    expect(window.localStorage.getItem(TOASTED_NOTICE_KEY)).toContain(ANNOUNCEMENT.id);
  });

  it("survives a browser that refuses localStorage", () => {
    const original = window.localStorage.setItem;
    window.localStorage.setItem = () => { throw new Error("private mode"); };
    try {
      expect(() => rememberToastedNotice(ANNOUNCEMENT.id)).not.toThrow();
    } finally {
      window.localStorage.setItem = original;
    }
  });

  it("SOURCE PIN: the toast's close handler never dismisses", () => {
    // ⚠️ ProductNoticesHost has no unit coverage, so every assertion above is
    // blind to the one line that actually caused the bug. A mutation making
    // dismissNotice clear the bell again turns NOTHING red without this.
    // Comments are stripped first: the fix site quotes the old call to explain
    // itself, and this repo has shipped a vacuous source scan that way before.
    const src = readFileSync(join(__dirname, "..", "..", "components", "ProductNoticesHost.tsx"), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, " ")
      .replace(/^\s*\/\/.*$/gm, " ");
    const handler = src.slice(src.indexOf("const dismissNotice"), src.indexOf("return (", src.indexOf("const dismissNotice")));
    expect(handler).toContain("rememberToastedNotice");
    expect(handler).not.toContain("persistDismissedNotice");
    expect(handler).not.toContain("setNotice(");
  });

  it("a toast can never show what the bell is not carrying", () => {
    // pendingToastNotice derives from the bell's answer rather than scanning
    // the list again, so "I saw a toast but the bell is empty" is not a state
    // this code can reach.
    expect(pendingToastNotice(null, [])).toBeNull();
  });
});
