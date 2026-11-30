import { ImageResponse } from "next/og";
import { OG_CONTENT_TYPE, OG_SIZE, blogOgImage } from "@/lib/ogImage";

export const dynamic = "force-static";
export const alt = "The Waiter and the Chef: Why Smiling Less Can Help Your Job Interview · Resunova";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function OgImage() {
  return new ImageResponse(
    blogOgImage({
      kicker: "Interviews",
      title: "The waiter and the chef: why smiling less can help your job interview.",
    }),
    size,
  );
}
