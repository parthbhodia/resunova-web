import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  BLOG_LAST_MODIFIED,
  BLOG_POSTS,
  blogPostCanonical,
  blogPostHref,
  createBlogPostJsonLd,
  createBlogPostMetadata,
  formatPublishedAt,
} from "@/lib/atsBlogPosts";
import { SITE_URL } from "@/lib/brand";

describe("blog SEO contract", () => {
  it("keeps slugs unique and dates valid", () => {
    expect(new Set(BLOG_POSTS.map((post) => post.slug)).size).toBe(BLOG_POSTS.length);

    for (const post of BLOG_POSTS) {
      expect(post.publishedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(post.modifiedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(post.modifiedAt >= post.publishedAt).toBe(true);
      expect(post.seoTitle.length).toBeLessThanOrEqual(60);
      expect(post.seoDescription.length).toBeLessThanOrEqual(160);
      expect(post.relatedSlugs.length).toBeGreaterThan(0);
      expect(post.relatedSlugs).not.toContain(post.slug);
      for (const relatedSlug of post.relatedSlugs) {
        expect(BLOG_POSTS.some((candidate) => candidate.slug === relatedSlug)).toBe(true);
      }
    }

    // Sitemap freshness signal: the newest modifiedAt across all posts. Bump
    // this when you publish, so an accidental date edit on an old post (which
    // would silently misreport the whole blog's freshness) fails here instead.
    expect(BLOG_LAST_MODIFIED).toBe("2026-12-05");
  });

  /**
   * Every post must be REACHABLE from another post, not merely link out of one.
   *
   * The check above is outbound-only, and that asymmetry is how
   * `smiling-in-job-interviews` shipped invisible: a new post arrives with its
   * own relatedSlugs filled in, and nobody goes back to edit the twelve posts
   * that should now point at it. Outbound coverage looks complete the whole
   * time, because the orphan is the one post no list mentions.
   *
   * Counted over the first THREE entries only, because `BlogArticleLayout`
   * renders `relatedSlugs.slice(0, 3)` — a link in position four is a link
   * nobody can click, which would make this guard pass on an unreachable post.
   */
  it("leaves no post orphaned: every article is linked from another one", () => {
    const RENDERED = 3; // keep in sync with BlogArticleLayout's slice
    const inbound = new Map(BLOG_POSTS.map((post) => [post.slug, 0]));
    for (const post of BLOG_POSTS) {
      for (const slug of post.relatedSlugs.slice(0, RENDERED)) {
        if (slug !== post.slug) inbound.set(slug, (inbound.get(slug) ?? 0) + 1);
      }
    }
    const orphans = [...inbound].filter(([, n]) => n === 0).map(([slug]) => slug);
    expect(orphans).toEqual([]);
  });

  it("creates canonical article metadata without a duplicate brand suffix", () => {
    for (const post of BLOG_POSTS) {
      const metadata = createBlogPostMetadata(post.slug);
      const canonical = blogPostCanonical(post.slug);
      const openGraph = metadata.openGraph as {
        type: string;
        url: string;
        publishedTime: string;
        modifiedTime: string;
      };

      expect(metadata.title).toBe(post.seoTitle);
      expect(metadata.authors).toEqual([{ name: "Resunova Team" }]);
      expect((openGraph as { authors?: string[] }).authors).toEqual(["Resunova Team"]);
      expect(String(metadata.title)).not.toContain("Resunova Blog");
      expect(metadata.alternates?.canonical).toBe(canonical);
      expect(openGraph.type).toBe("article");
      expect(openGraph.url).toBe(canonical);
      expect(metadata.openGraph?.title).toBe(post.title);
      expect(openGraph.publishedTime).toBe(`${post.publishedAt}T00:00:00.000Z`);
      expect(openGraph.modifiedTime).toBe(`${post.modifiedAt}T00:00:00.000Z`);
      expect(blogPostHref(post.slug)).toBe(`/blog/${post.slug}/`);
      // A hand-written image URL here overrides the real generated one and 404s.
      expect(metadata.openGraph).not.toHaveProperty("images");
      expect(metadata.twitter).not.toHaveProperty("images");
    }
  });

  it("creates BlogPosting and breadcrumb schema for every article", () => {
    for (const post of BLOG_POSTS) {
      const [article, breadcrumb] = createBlogPostJsonLd(post.slug) as Record<string, unknown>[];

      expect(article["@type"]).toBe("BlogPosting");
      expect(article.headline).toBe(post.title);
      expect(article.datePublished).toBe(post.publishedAt);
      expect(article.dateModified).toBe(post.modifiedAt);
      expect(breadcrumb["@type"]).toBe("BreadcrumbList");
      expect(article.image).toBe(`${SITE_URL}/blog-image/${post.slug}/`);
    }
  });

  it("has a route and social image for every registered article", () => {
    for (const post of BLOG_POSTS) {
      const route = resolve(process.cwd(), "app", "(marketing)", "blog", post.slug, "page.tsx");
      const image = resolve(process.cwd(), "app", "(marketing)", "blog", post.slug, "opengraph-image.tsx");

      expect(existsSync(route), `${post.slug} route is missing`).toBe(true);
      expect(existsSync(image), `${post.slug} social image is missing`).toBe(true);
      expect(readFileSync(route, "utf8")).toContain(`createBlogPostMetadata("${post.slug}")`);
    }
  });

  it("rejects invalid display dates", () => {
    expect(formatPublishedAt("2026-00-10")).toBeNull();
    expect(formatPublishedAt("2026-13-10")).toBeNull();
    expect(formatPublishedAt("not-a-date")).toBeNull();
  });
});
