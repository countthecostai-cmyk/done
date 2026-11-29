// Writes public/ for the add-to-home-screen web build of one app variant:
// a static launch splash (shown while the app's code loads), the web app
// manifest and home-screen icons. Usage: node scripts/phone-web-public.mjs done|doer [/base]
import { mkdirSync, rmSync, writeFileSync, copyFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const variant = process.argv[2] === "doer" ? "doer" : "done";
const base = (process.argv[3] ?? "").replace(/\/$/, "");
const V = {
  done: { name: "Done", title: "Done — Local help, on demand", bg: "#0E1116", desc: "Local help, on demand. Book someone nearby for moving, cleaning, yard work, errands and more." },
  doer: { name: "Doer", title: "Doer by Done — Earn doing local jobs", bg: "#2E5BFF", desc: "Earn doing local jobs near you. Pick the jobs you want and get paid." },
}[variant];

rmSync("public", { recursive: true, force: true });
mkdirSync("public/icons", { recursive: true });
const src = `assets/brand/${variant}-icon.png`;
copyFileSync(src, "public/icons/icon-1024.png");
copyFileSync(`assets/brand/${variant}-splash.png`, "public/icons/splash.png");
// Resize with sharp if present, else ship the 1024 icon at every size.
for (const s of [180, 192, 512]) {
  try {
    execFileSync("python3", ["-I", "-c",
      "import sys;from PIL import Image;Image.open(sys.argv[1]).convert('RGB').resize((int(sys.argv[3]),)*2,Image.LANCZOS).save(sys.argv[2])",
      src, `public/icons/icon-${s}.png`, String(s)]);
  } catch {
    copyFileSync(src, `public/icons/icon-${s}.png`);
  }
}

writeFileSync("public/manifest.webmanifest", JSON.stringify({
  name: V.name,
  short_name: V.name,
  description: V.desc,
  start_url: `${base}/`,
  scope: `${base}/`,
  display: "standalone",
  orientation: "portrait",
  background_color: V.bg,
  theme_color: V.bg,
  icons: [
    { src: `${base}/icons/icon-192.png`, sizes: "192x192", type: "image/png" },
    { src: `${base}/icons/icon-512.png`, sizes: "512x512", type: "image/png" },
    { src: `${base}/icons/icon-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
  ],
}, null, 2));

writeFileSync("public/index.html", `<!doctype html>
<html lang="%LANG_ISO_CODE%">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, shrink-to-fit=no" />
    <title>${V.title}</title>
    <meta name="description" content="${V.desc}" />
    <meta name="theme-color" content="${V.bg}" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
    <meta name="apple-mobile-web-app-title" content="${V.name}" />
    <link rel="manifest" href="${base}/manifest.webmanifest" />
    <link rel="apple-touch-icon" href="${base}/icons/icon-180.png" />
    <style id="expo-reset">
      html, body { height: 100%; margin: 0; }
      body { overflow: hidden; overscroll-behavior: none; -webkit-tap-highlight-color: transparent; background: ${V.bg}; }
      #root { display: flex; height: 100%; flex: 1; }
      #boot-splash { position: fixed; inset: 0; z-index: 9999; display: flex; align-items: center; justify-content: center; background: ${V.bg}; }
      #boot-splash img { width: 160px; height: 160px; }
    </style>
  </head>
  <body>
    <noscript>You need to enable JavaScript to run ${V.name}.</noscript>
    <div id="boot-splash"><img src="${base}/icons/splash.png" alt="${V.name}" /></div>
    <div id="root"></div>
  </body>
</html>
`);
console.log(`public/ written for ${variant} at base '${base || "/"}'`);
