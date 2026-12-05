import { ImageResponse } from "next/og";
import { BLOG_POSTS, blogPostBySlug } from "@/lib/atsBlogPosts";
import { OG_SIZE, blogOgImage } from "@/lib/ogImage";

// Fixed per-post image URL for structured data, which can't reference opengraph-image.tsx.
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return BLOG_POSTS.map(({ slug }) => ({ slug }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const post = blogPostBySlug((await params).slug);
  if (!post) return new Response("Not found", { status: 404 });

  return new ImageResponse(blogOgImage({ kicker: post.tag, title: post.title, stat: post.stat }), OG_SIZE);
}
