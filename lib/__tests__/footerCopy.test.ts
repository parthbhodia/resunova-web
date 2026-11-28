/**
 * No public surface may claim the PRODUCT is free.
 *
 * ⚠️ WHY THIS FILE EXISTS. The footer shipped "Résumé scoring and tailoring,
 * free for students and job seekers" on every public page while Pro was a paid
 * plan. It survived because the repo's copy guard, scanRequiresAccount.test.ts,
 * polices a different claim: whether a surface says a scan needs no ACCOUNT.
 * "Free for students" says nothing about accounts, so that guard was blind to
 * it by construction, and a guard that cannot see a claim is indistinguishable
 * from a product that never made it.
 *
 * The rule is narrow on purpose. A BOUNDED allowance stated plainly ("3 free
 * scans a day") is true and is the offer worth making. What is banned is an
 * UNBOUNDED claim that the product, or the product for some named group, costs
 * nothing: that is false the moment a paid plan exists, and it is the kind of
 * sentence that reads as reassuring while quietly misleading someone into a
 * paywall.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "..", "..");

/** Surfaces a signed-out visitor can read. */
const PUBLIC_SURFACES = [
  "components/site/PublicSiteFrame.tsx",
  "components/LandingPage.tsx",
];

/** Strip comments: the deletion sites quote the old copy to explain it. */
function visibleCopy(source: string): string {
  return source
    .replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, " ")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/^\s*\/\/.*$/gm, " ");
}

/**
 * An unbounded "this costs nothing" claim.
 *
 * "free for students", "free for everyone", "completely free", "always free",
 * "100% free". NOT matched: "3 free scans a day", "free with an account",
 * "free to try" — each names a bound the product actually honours.
 */
const UNBOUNDED_FREE = /\b(?:free\s+for\s+(?:students|job\s*seekers|everyone|all)\b|(?:completely|totally|always|100%|entirely)\s+free\b|free\s+forever\b)/i;

describe("public copy never claims the product is free", () => {
  for (const rel of PUBLIC_SURFACES) {
    it(`${rel} makes no unbounded free claim`, () => {
      const copy = visibleCopy(readFileSync(join(ROOT, rel), "utf8"));
      const hit = copy.match(UNBOUNDED_FREE);
      expect(
        hit ? `${rel} claims: "${hit[0]}". Pro is a paid plan; state the bounded allowance instead.` : null,
      ).toBeNull();
    });
  }

  it("still catches the exact sentence that shipped", () => {
    // A guard whose pattern no longer matches the defect it was written for is
    // a guard that has quietly stopped working.
    expect(UNBOUNDED_FREE.test("Résumé scoring and tailoring, free for students and job seekers.")).toBe(true);
  });

  it("allows a bounded allowance, which is the true and better offer", () => {
    expect(UNBOUNDED_FREE.test("3 free scans a day, no credit card.")).toBe(false);
    expect(UNBOUNDED_FREE.test("Free with an account, 3 scans a day.")).toBe(false);
  });

  it("reads the cap from planLimits rather than a typed number", () => {
    // A hardcoded "3" becomes wrong the day the limit moves, which is how the
    // first false claim got there.
    for (const rel of PUBLIC_SURFACES) {
      const src = readFileSync(join(ROOT, rel), "utf8");
      if (!/free scans a day/i.test(visibleCopy(src))) continue;
      expect(src).toMatch(/FREE_SCAN_DAILY_LIMIT/);
    }
  });
});
