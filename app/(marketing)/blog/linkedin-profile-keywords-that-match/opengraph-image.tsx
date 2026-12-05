import { ImageResponse } from "next/og";
import { OG_SIZE, OG_CONTENT_TYPE, blogOgImage } from "@/lib/ogImage";
import { blogPostBySlug } from "@/lib/atsBlogPosts";

export const dynamic = "force-static";
export const alt = "37% is all the most common spelling of one skill covers. It is written three ways.";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

const POST = blogPostBySlug("linkedin-profile-keywords-that-match");

export default function Image() {
  return new ImageResponse(
    blogOgImage({
      kicker: "Data",
      title: "is all the most common spelling of one skill covers. It is written three ways.",
      stat: POST?.stat,
    }),
    size,
  );
}
