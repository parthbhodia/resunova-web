import { ImageResponse } from "next/og";
import { OG_SIZE, OG_CONTENT_TYPE, blogOgImage } from "@/lib/ogImage";
import { blogPostBySlug } from "@/lib/atsBlogPosts";

export const dynamic = "force-static";
export const alt = "27% of active US job postings have been open 90 days or more. We measured ghost jobs.";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

const POST = blogPostBySlug("ghost-jobs-what-we-measured");

export default function Image() {
  return new ImageResponse(
    blogOgImage({
      kicker: "Data",
      title: "of active US job postings have been open 90 days or more. We measured ghost jobs.",
      stat: POST?.stat,
    }),
    size,
  );
}
