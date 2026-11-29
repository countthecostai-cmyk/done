import { ImageResponse } from "next/og";
import { markDataUri } from "@/components/brand/markSvg";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

// Full-bleed square: iOS rounds the corners itself.
export default function AppleIcon() {
  return new ImageResponse(
    (
      <img src={markDataUri("done", { rounded: false })} width={180} height={180} alt="" />
    ),
    { ...size }
  );
}
