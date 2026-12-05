/**
 * Analyze on a tablet or phone is one scrolling page with two tabs.
 *
 * Field report: "the analyze on iPad is too difficult to use". Measured at
 * 820x1180 before this: the résumé sat in its own scrolling box (516px tall
 * for 1,095px of content) above the fixes, inside a page that also scrolled,
 * so a finger scrolled whichever one it happened to land on.
 *
 * jsdom does no layout, so what can be held here is the stylesheet and the
 * wiring. The behaviour itself was driven in a real browser at iPad size.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const src = readFileSync(join(process.cwd(), "components/AnalyzeResume.tsx"), "utf8");
const code = src.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/^\s*\/\/.*$/gm, "");
const narrow = code.slice(code.lastIndexOf("@media (max-width: 1024px) {", code.indexOf(".az-mobile-tabs {")));

describe("Analyze on a tablet", () => {
  it("shows one of the résumé and the fixes at a time", () => {
    expect(code).toContain("data-mobile-tab={mobileTab}");
    expect(narrow).toContain('[data-mobile-tab="resume"] .az-split-work-slot');
    expect(narrow).toContain('[data-mobile-tab="fixes"] .az-split-resume-slot');
  });

  it("does not give the résumé a scrolling box of its own", () => {
    const slot = narrow.slice(narrow.indexOf(".az-split-resume-slot {"), narrow.indexOf(".az-mobile-tabs {"));
    expect(slot).toContain("max-height: none !important");
    expect(slot).toContain("overflow: visible !important");
    expect(slot).not.toMatch(/max-height:\s*\d+vh/);
    expect(slot).not.toMatch(/overflow-y:\s*auto/);
  });

  it("gives both tabs a 44px target", () => {
    const tabs = narrow.slice(narrow.indexOf(".az-mobile-tabs button {"));
    expect(tabs.slice(0, tabs.indexOf("}"))).toContain("min-height: 44px");
  });

  it("opens on the résumé, and a category picked in the score details goes to the fixes", () => {
    expect(code).toContain('useState<"resume" | "fixes">("resume")');
    expect(code).toContain('if (!isActive) setMobileTab("fixes");');
  });

  it("names the fix for a picked line on the tab instead of moving the person there", () => {
    expect(code).toContain('"See the fix for this line"');
    const pick = code.slice(code.indexOf("const handleBulletSelectFromPreview"), code.indexOf("const bulletBlurClearRef"));
    expect(pick).not.toContain("setMobileTab");
  });

  it("renders the tabs only at the width where the columns are stacked", () => {
    expect(code).toMatch(/\{narrowScreen \? \(\s*<div className="az-mobile-tabs"/);
  });
});
