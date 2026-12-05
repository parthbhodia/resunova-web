import { ImageResponse } from "next/og";
import { OG_SIZE, OG_CONTENT_TYPE, blogOgImage } from "@/lib/ogImage";
import { blogPostBySlug } from "@/lib/atsBlogPosts";

export const dynamic = "force-static";
export const alt = "38% of one day's new job postings were exact duplicates.";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

// Title is card-specific (shorter than the post's h1), but the stat is read
// from the post data so this card and the blog index can't drift apart.
const POST = blogPostBySlug("ghost-jobs-duplicate-postings");

export default function Image() {
  return new ImageResponse(
    blogOgImage({
      kicker: "Data",
      title: "of one day's new job postings were exact duplicates",
      stat: POST?.stat,
    }),
    size,
  );
}
