import Link from "next/link";
import type { ReactNode } from "react";
import BlogEngagement from "@/components/blog/BlogEngagement";
import BlogReaderPrompt from "@/components/blog/BlogReaderPrompt";
import BlogSubscribe from "@/components/blog/BlogSubscribe";
import { PostMetaLine, TagPill } from "@/components/blog/postChrome";
import JsonLd from "@/components/seo/JsonLd";
import {
  BLOG_POSTS,
  blogAuthorName,
  blogPostBySlug,
  blogPostHref,
  createBlogPostJsonLd,
  formatPublishedAt,
} from "@/lib/atsBlogPosts";

export default function BlogArticleLayout({
  title,
  subtitle,
  meta,
  /** The blog post's slug (its /blog/<slug>/ segment). Renders the views/likes strip when set. */
  slug,
  children,
}: {
  title: string;
  subtitle?: string;
  meta?: ReactNode;
  slug?: string;
  children: ReactNode;
}) {
  const post = slug ? blogPostBySlug(slug) : undefined;
  const articleMeta = meta ?? (post ? (
    <ByLine
      readMinutes={post.readMinutes}
      published={formatPublishedAt(post.publishedAt) ?? post.publishedAt}
      updated={post.modifiedAt !== post.publishedAt ? formatPublishedAt(post.modifiedAt) ?? post.modifiedAt : undefined}
    />
  ) : null);

  // Chrome lives on app/(marketing)/layout.tsx (PublicSiteFrame). This layout
  // is article content only — no nested <main> under the frame landmark.
  return (
    <div
      style={{
        maxWidth: 760,
        margin: "0 auto",
        padding: "48px 24px 100px",
        color: "var(--text)",
        fontFamily: "'DM Sans', -apple-system, sans-serif",
      }}
    >
      <p style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--accent)", marginBottom: 12 }}>
        Blog
      </p>
      <h1 style={{ fontSize: 36, fontWeight: 800, letterSpacing: -1.1, lineHeight: 1.12, margin: "0 0 14px" }}>
        {title}
      </h1>
      {subtitle ? (
        <p style={{ fontSize: 15, color: "var(--muted)", lineHeight: 1.65, margin: "0 0 16px" }}>
          {subtitle}
        </p>
      ) : null}
      {slug ? <JsonLd data={createBlogPostJsonLd(slug)} /> : null}
      {articleMeta ? <div style={{ margin: "0 0 14px" }}>{articleMeta}</div> : null}
      {slug ? (
        <BlogEngagement slug={slug} />
      ) : (
        <div style={{ margin: articleMeta ? "0 0 32px" : "0 0 36px", paddingBottom: 28, borderBottom: "1px solid var(--border)" }} />
      )}
      <article data-blog-article="" style={{ fontSize: 15, lineHeight: 1.75, color: "var(--muted)" }}>{children}</article>
      {/* Subscribe sits above "Continue reading" on purpose: a reader who has
          finished the piece is at peak intent, and the related-posts list is
          an invitation to leave this page. */}
      <BlogSubscribe source={slug ?? "article"} />
      {slug ? <RelatedPosts currentSlug={slug} /> : null}
      {slug ? <BlogReaderPrompt slug={slug} /> : null}
    </div>
  );
}

/* Byline / read-time row shown under the subtitle. */
function ByLine({
  readMinutes,
  published,
  updated,
}: {
  readMinutes: number;
  published: string;
  updated?: string;
}) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", fontSize: 13, color: "var(--dim)" }}>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
        <span style={{ width: 22, height: 22, borderRadius: 6, background: "var(--accent-bg)", color: "var(--accent)", fontSize: 12, fontWeight: 800, display: "inline-flex", alignItems: "center", justifyContent: "center" }} aria-hidden>
          {blogAuthorName().charAt(0).toUpperCase()}
        </span>
        {blogAuthorName()}
      </span>
      <span aria-hidden>·</span>
      <span>{readMinutes} min read</span>
      <span aria-hidden>·</span>
      <span>Published {published}</span>
      {updated ? <span aria-hidden>·</span> : null}
      {updated ? <span>Updated {updated}</span> : null}
    </div>
  );
}

function RelatedPosts({ currentSlug }: { currentSlug: string }) {
  const current = blogPostBySlug(currentSlug);
  if (!current) return null;

  const related = current.relatedSlugs
    .map((slug) => BLOG_POSTS.find((post) => post.slug === slug))
    .filter((post): post is (typeof BLOG_POSTS)[number] => post !== undefined)
    .slice(0, 3);

  if (related.length === 0) return null;

  return (
    <aside style={{ marginTop: 56, borderTop: "1px solid var(--border)", paddingTop: 28 }} aria-labelledby="related-posts-heading">
      <h2 id="related-posts-heading" style={{ margin: "0 0 16px", fontSize: 19, color: "var(--text)" }}>
        Continue reading
      </h2>
      {/* Cards, not rows. At the foot of a long article a reader is deciding
          whether to leave, and three title-plus-paragraph rows read as the end
          of the page rather than as three choices. A bordered surface per post
          gives each one an edge to land on, and makes the whole card the hit
          target instead of the title alone.

          Layout is page-scoped CSS (`.blog-rec*` in globals.css) because the
          hover lift, the description clamp and the responsive track all need
          selectors inline styles cannot express. Per DESIGN.md these are static
          link rows, so they stay plain elements rather than MUI. */}
      <ul className="blog-rec-grid">
        {related.map((post) => (
          <li key={post.slug} className="blog-rec-item">
            <Link href={blogPostHref(post.slug)} className="blog-rec-card">
              <TagPill tag={post.tag} />
              <span className="blog-rec-title">{post.title}</span>
              <span className="blog-rec-desc">{post.description}</span>
              <PostMetaLine post={post} showDate={false} />
            </Link>
          </li>
        ))}
      </ul>
    </aside>
  );
}


/* On-page table of contents. */
function TableOfContents({ items }: { items: { id: string; label: string }[] }) {
  return (
    <nav
      aria-label="On this page"
      style={{
        margin: "0 0 36px",
        borderRadius: 14,
        border: "1px solid var(--border)",
        background: "var(--surface)",
        padding: "16px 20px",
      }}
    >
      <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--dim)", margin: "0 0 12px" }}>
        On this page
      </p>
      <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px 24px" }}>
        {items.map((it, i) => (
          <li key={it.id} style={{ display: "flex", gap: 8, fontSize: 14 }}>
            <span style={{ color: "var(--dim)", fontWeight: 700, flexShrink: 0 }}>{String(i + 1).padStart(2, "0")}</span>
            <a href={`#${it.id}`} style={{ color: "var(--muted)", textDecoration: "none" }}>
              {it.label}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/* A titled section with an optional anchor + numbered step badge. */
function ArticleSection({
  title,
  id,
  step,
  children,
}: {
  title: string;
  id?: string;
  step?: number;
  children: ReactNode;
}) {
  return (
    <section id={id} style={{ marginBottom: 36, scrollMarginTop: 72 }}>
      <h2 style={{ fontSize: 21, fontWeight: 700, color: "var(--text)", letterSpacing: -0.4, margin: "0 0 12px", display: "flex", alignItems: "center", gap: 12 }}>
        {typeof step === "number" ? (
          <span
            aria-hidden
            style={{
              flexShrink: 0,
              width: 30,
              height: 30,
              borderRadius: 9,
              background: "var(--accent)",
              color: "var(--on-fill)",
              fontSize: 15,
              fontWeight: 800,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {step}
          </span>
        ) : null}
        <span>{title}</span>
      </h2>
      {children}
    </section>
  );
}

function List({ items }: { items: { text: ReactNode }[] }) {
  return (
    <ul style={{ margin: 0, paddingLeft: 22, display: "flex", flexDirection: "column", gap: 10 }}>
      {items.map((item, i) => (
        <li key={i} style={{ color: "var(--muted)" }}>{item.text}</li>
      ))}
    </ul>
  );
}

/* Wraps a product visual with a caption. */
function Figure({ children, caption }: { children: ReactNode; caption: string }) {
  return (
    <figure style={{ margin: "22px 0" }}>
      {children}
      <figcaption style={{ marginTop: 10, fontSize: 13, color: "var(--dim)", textAlign: "center", lineHeight: 1.5 }}>
        {caption}
      </figcaption>
    </figure>
  );
}

/* Tip / warning callout. */
function Callout({ kind = "tip", title, children }: { kind?: "tip" | "warn"; title: string; children: ReactNode }) {
  const tip = kind === "tip";
  const accent = tip ? "var(--accent)" : "var(--red)";
  const bg = tip ? "var(--accent-bg)" : "var(--red-bg)";
  return (
    <div
      style={{
        margin: "20px 0",
        borderRadius: 12,
        border: `1px solid ${tip ? "rgba(47,129,247,0.3)" : "rgba(248,113,113,0.3)"}`,
        background: bg,
        padding: "14px 16px",
        display: "flex",
        gap: 12,
      }}
    >
      <span aria-hidden style={{ color: accent, fontSize: 16, lineHeight: 1.4, flexShrink: 0 }}>
        {tip ? "💡" : "⚠️"}
      </span>
      <div>
        <p style={{ margin: "0 0 4px", fontSize: 14, fontWeight: 700, color: "var(--text)" }}>{title}</p>
        <div style={{ fontSize: 14, color: "var(--muted)", lineHeight: 1.6 }}>{children}</div>
      </div>
    </div>
  );
}

/* Bottom-of-article call to action card. */
function CTACard({ heading, body, href, cta }: { heading: string; body: string; href: string; cta: string }) {
  return (
    <div
      style={{
        margin: "40px 0 8px",
        borderRadius: 16,
        border: "1px solid rgba(47,129,247,0.3)",
        background: "linear-gradient(135deg, var(--accent-bg), transparent 70%)",
        padding: "26px 24px",
        textAlign: "center",
      }}
    >
      <h2 style={{ fontSize: 20, fontWeight: 800, color: "var(--text)", letterSpacing: -0.4, margin: "0 0 8px" }}>{heading}</h2>
      <p style={{ fontSize: 14, color: "var(--muted)", lineHeight: 1.6, margin: "0 auto 18px", maxWidth: 460 }}>{body}</p>
      <Link
        href={href}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 8,
          padding: "11px 22px",
          borderRadius: 10,
          background: "var(--accent)",
          color: "var(--on-fill)",
          fontSize: 14,
          fontWeight: 700,
          textDecoration: "none",
        }}
      >
        {cta}
        <svg width="15" height="15" viewBox="0 0 14 14" fill="none" aria-hidden>
          <path d="M5 3l4 4-4 4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </Link>
    </div>
  );
}

export { ArticleSection as Section, List, ByLine, TableOfContents, Figure, Callout, CTACard };
