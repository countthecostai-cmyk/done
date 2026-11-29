import { ImageResponse } from "next/og";
import { markDataUri } from "@/components/brand/markSvg";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Done — Local help, on demand";

// Bricolage Grotesque for the wordmark and tagline; falls back to the default font if Google Fonts can't be reached.
async function loadBrandFont(weight: 500 | 800): Promise<ArrayBuffer | null> {
  try {
    const css = await (
      await fetch(`https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@${weight}`)
    ).text();
    const url = css.match(/src: url\((.+?)\) format\('(opentype|truetype)'\)/)?.[1];
    if (!url) return null;
    const res = await fetch(url);
    return res.ok ? await res.arrayBuffer() : null;
  } catch {
    return null;
  }
}

export default async function OpengraphImage() {
  const [heavy, medium] = await Promise.all([loadBrandFont(800), loadBrandFont(500)]);
  const brandFont = heavy && medium;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#0E1116",
          color: "#ffffff",
          fontFamily: "Arial, Helvetica, sans-serif",
        }}
      >
        <img src={markDataUri("done", { rounded: false })} width={200} height={200} alt="" />
        <div style={{ display: "flex", marginTop: 28, fontSize: 96, fontWeight: 800, letterSpacing: -4, fontFamily: brandFont ? "Bricolage" : undefined }}>
          done<span style={{ color: "#5B82FF" }}>.</span>
        </div>
        <div style={{ display: "flex", marginTop: 12, fontSize: 34, fontWeight: 500, color: "rgba(255,255,255,0.72)", fontFamily: brandFont ? "Bricolage" : undefined }}>
          Local help, on demand
        </div>
      </div>
    ),
    {
      ...size,
      fonts:
        heavy && medium
          ? [
              { name: "Bricolage", data: heavy, weight: 800, style: "normal" },
              { name: "Bricolage", data: medium, weight: 500, style: "normal" },
            ]
          : undefined,
    }
  );
}
