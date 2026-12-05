import { ImageResponse } from "next/og";
import { OG_SIZE, OG_CONTENT_TYPE, blogOgImage } from "@/lib/ogImage";
import { blogPostBySlug } from "@/lib/atsBlogPosts";

export const dynamic = "force-static";
export const alt = "LinkedIn keyword hacks that match how recruiters actually search";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

const POST = blogPostBySlug("linkedin-profile-keywords-that-match");

export default function Image() {
  return new ImageResponse(
    blogOgImage({
      kicker: "Data",
      title: "One skill, three spellings, three separate searches",
      stat: POST?.stat,
    }),
    size,
  );
}
