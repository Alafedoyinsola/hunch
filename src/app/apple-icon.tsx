import { ImageResponse } from "next/og";
import { HunchMark } from "@/lib/og-mark";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: 180, height: 180, display: "flex" }}>
        <HunchMark size={180} />
      </div>
    ),
    size,
  );
}
