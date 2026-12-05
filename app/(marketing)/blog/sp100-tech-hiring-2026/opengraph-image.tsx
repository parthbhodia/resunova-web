import { ImageResponse } from "next/og";
import { blogPostBySlug } from "@/lib/atsBlogPosts";
import { OG_CONTENT_TYPE, OG_SIZE, blogOgImage } from "@/lib/ogImage";

export const dynamic = "force-static";
export const alt = "5% of big-company tech roles are remote. The rest of the market: 14%.";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

const POST = blogPostBySlug("sp100-tech-hiring-2026");

export default function Image() {
  return new ImageResponse(
    blogOgImage({ kicker: "Data", title: "of big-company tech roles are remote. The rest of the market: 14%.", stat: POST?.stat }),
    size,
  );
}
