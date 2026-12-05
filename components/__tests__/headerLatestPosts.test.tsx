import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { BLOG_POSTS, latestBlogPosts, blogPostHref } from "@/lib/atsBlogPosts";

/**
 * The site header's blog list is the one surface in the product whose job is
 * recency. Every other in-product blog link is a curated contextual pointer
 * (the template gallery says so in its own comment), and those are correct as
 * hand-written links. This one is a LIST OF POSTS, it renders on every
 * marketing page, and for over a year it named three fixed 2025-era posts, so
 * a new post could only ever be found by someone who already went to /blog/.
 *
 * These tests pin the structural fix rather than the current contents: the
 * header must DERIVE its list, so a new post reaches it with no edit here.
 */
describe("latestBlogPosts", () => {
  it("returns the most recently published posts, newest first", () => {
    // Over the WHOLE registry, not a slice of it. The first few entries happen
    // to be in date order already, so asking for four would pass against an
    // implementation that never sorts at all.
    const got = latestBlogPosts(BLOG_POSTS.length);
    expect(got).toHaveLength(BLOG_POSTS.length);
    const dates = got.map((p) => p.publishedAt);
    expect([...dates].sort().reverse()).toEqual(dates);
  });

  it("is actually sorting, because the registry is not already in date order", () => {
    // Guards the test above: if the registry ever becomes pre-sorted, this
    // fails and tells you the ordering test has quietly gone vacuous.
    const asWritten = BLOG_POSTS.map((p) => p.publishedAt);
    expect([...asWritten].sort().reverse()).not.toEqual(asWritten);
  });

  it("breaks same-day ties by registry order, so the result is deterministic", () => {
    expect(latestBlogPosts(3).map((p) => p.slug)).toEqual(latestBlogPosts(3).map((p) => p.slug));
    const sameDay = BLOG_POSTS.filter((p) => p.publishedAt === BLOG_POSTS[0].publishedAt);
    if (sameDay.length > 1) {
      const got = latestBlogPosts(sameDay.length).map((p) => p.slug);
      expect(got).toEqual(sameDay.map((p) => p.slug));
    }
  });

  it("never returns more than the registry holds", () => {
    expect(latestBlogPosts(BLOG_POSTS.length + 10)).toHaveLength(BLOG_POSTS.length);
  });

  it("asks for nothing and gets nothing rather than throwing", () => {
    expect(latestBlogPosts(0)).toEqual([]);
    expect(latestBlogPosts(Number.NaN)).toEqual([]);
  });

  it("returns nothing for a negative count rather than dropping the last post", () => {
    // slice(0, -1) would silently return every post but the last, which is why
    // the guard exists; zero alone cannot prove that, since slice(0, 0) is [].
    expect(latestBlogPosts(-1)).toEqual([]);
  });
});

describe("the header derives its blog list", () => {
  const src = readFileSync("components/landing/LandingHeader.tsx", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

  it("calls latestBlogPosts instead of naming posts by hand", () => {
    expect(src).toMatch(/latestBlogPosts\(/);
  });

  it("hardcodes no /blog/<slug> link, which is how the list froze before", () => {
    const hardcoded = src.match(/["']\/blog\/[a-z0-9-]+/g) ?? [];
    expect(hardcoded).toEqual([]);
  });

  it("still offers a way into the blog index", () => {
    expect(src).toMatch(/["']\/blog\/?["']/);
  });

  it("a post added to the registry needs no edit here to be reachable", () => {
    // The header renders whatever latestBlogPosts returns, so the newest post
    // is reachable by construction. Pin that the newest post's href is the one
    // the shared helper builds, not a shape the header invents.
    const newest = latestBlogPosts(1)[0];
    expect(blogPostHref(newest.slug)).toContain(newest.slug);
    expect(src).toMatch(/blogPostHref\(/);
  });
});
