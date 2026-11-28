import { describe, expect, it } from "vitest";
import {
  IMAGE_URL_PREFIX,
  draftErrors,
  draftToPayload,
  emptyDraft,
  fieldsFromServer,
  todayVersion,
  type Draft,
} from "@/lib/adminReleaseNotes";

const good = (over: Partial<Draft> = {}): Draft => ({
  ...emptyDraft(new Date(2026, 10, 28)),
  title: "Daily job alerts",
  summary: "Matches by email.",
  items: [{ kind: "new", text: "A morning email." }],
  ...over,
});

describe("release note drafts", () => {
  it("defaults the version to today's date", () => {
    expect(todayVersion(new Date(2026, 0, 5))).toBe("2026.01.05");
    expect(emptyDraft(new Date(2026, 10, 28)).version).toBe("2026.11.28");
  });

  it("a complete draft has no errors and blank optional fields go as null", () => {
    expect(draftErrors(good())).toEqual({});
    expect(draftToPayload(good({ items: [{ kind: "new", text: "  A  morning email. " }, { kind: "fixed", text: "  " }] }))).toEqual({
      version: "2026.11.28", title: "Daily job alerts", summary: "Matches by email.", body: null,
      items: [{ kind: "new", text: "A morning email." }],
      image_url: null, image_alt: null, href: null, cta: null, highlight: false,
    });
  });

  it("names every missing field", () => {
    const errors = draftErrors(good({ version: "", title: "", summary: "", items: [{ kind: "new", text: "" }] }));
    expect(Object.keys(errors).sort()).toEqual(["items", "summary", "title", "version"]);
  });

  it("keeps links on the site and needs a link for a button", () => {
    expect(draftErrors(good({ href: "https://evil.com" })).href).toBeTruthy();
    expect(draftErrors(good({ href: "//evil.com" })).href).toBeTruthy();
    expect(draftErrors(good({ cta: "Try it" })).cta).toBeTruthy();
    expect(draftErrors(good({ href: "/?view=jobs", cta: "Try it" }))).toEqual({});
  });

  it("only takes images from our storage or the site", () => {
    expect(draftErrors(good({ imageUrl: `${IMAGE_URL_PREFIX}notes/a.png` }))).toEqual({});
    expect(draftErrors(good({ imageUrl: "/images/a.png" }))).toEqual({});
    expect(draftErrors(good({ imageUrl: "https://tracker.example/p.gif" })).imageUrl).toBeTruthy();
    expect(draftErrors(good({ imageAlt: "A screenshot" })).imageAlt).toBeTruthy();
  });

  it("maps server field names onto the form's", () => {
    expect(fieldsFromServer({ image_url: "x", published_at: "y", version: "z", nonsense: "n" })).toEqual({
      imageUrl: "x", publishedAt: "y", version: "z",
    });
  });
});
