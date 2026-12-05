import { ImageResponse } from "next/og";
import { OG_SIZE, OG_CONTENT_TYPE, blogOgImage } from "@/lib/ogImage";
import { blogPostBySlug } from "@/lib/atsBlogPosts";

export const dynamic = "force-static";
export const alt = "We measured ghost jobs across 267,761 live job postings";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

const POST = blogPostBySlug("ghost-jobs-what-we-measured");

export default function Image() {
  return new ImageResponse(
    blogOgImage({
      kicker: "Data",
      title: "We measured ghost jobs across 267,761 live job postings",
      stat: POST?.stat,
    }),
    size,
  );
}
