import { ImageResponse } from "next/og";
import { OG_SIZE, OG_CONTENT_TYPE } from "@/lib/ogImage";

export const dynamic = "force-static";
export const alt = "127 applicants, or just 127 clicks? What LinkedIn's count cannot see on external-apply jobs.";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

// Its own design rather than the shared blog card: the hook is a question that
// has to read at feed-thumbnail size, so it is two large lines and little else.
// It stays a question on purpose; the post only says the count CAN be clicks.
export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "60px 72px",
          background: "#0b1220",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div style={{ width: 24, height: 24, borderRadius: 6, background: "#4c9aff", display: "flex" }} />
          <div style={{ fontSize: 32, color: "#ffffff", display: "flex" }}>Resunova</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 128, color: "#ffffff", lineHeight: 1.1, letterSpacing: -3, display: "flex" }}>
            127 applicants?
          </div>
          <div style={{ fontSize: 100, color: "#ffd24a", lineHeight: 1.15, letterSpacing: -2, display: "flex" }}>
            Or just 127 clicks?
          </div>
        </div>

        <div style={{ display: "flex", borderTop: "2px solid #26324a", paddingTop: 24 }}>
          <div style={{ fontSize: 32, color: "#b8c4da", display: "flex" }}>
            What LinkedIn&apos;s count can&apos;t see on external-apply jobs
          </div>
        </div>
      </div>
    ),
    size,
  );
}
