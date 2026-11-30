import { ImageResponse } from "next/og";
import { OG_CONTENT_TYPE, OG_SIZE, blogOgImage } from "@/lib/ogImage";

export const dynamic = "force-static";
export const alt = "Why Smiling Less Can Help Your Job Interview · Resunova";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function OgImage() {
  return new ImageResponse(
    blogOgImage({
      kicker: "Interviews",
      title: "Why smiling less can help your job interview.",
    }),
    size,
  );
}
