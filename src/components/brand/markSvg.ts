import { BRAND, BRAND_COLORS, type BrandVariant } from "./Mark";

// Static SVG string of the brand mark, for generated images (app icon, social card).
export function markSvg(variant: BrandVariant, { rounded = true }: { rounded?: boolean } = {}) {
  const { bg, dot } = BRAND[variant];
  const w = BRAND_COLORS.white;
  const letter = `<circle cx="42" cy="60" r="17" fill="none" stroke="${w}" stroke-width="11"/><rect x="53.5" y="30" width="11" height="52.5" rx="5.5" fill="${w}"/>`;
  const body =
    variant === "doer"
      ? `<g transform="translate(8,3)">${letter}<circle cx="59" cy="18" r="7.6" fill="${dot}"/></g>`
      : `<g transform="translate(-1.5,-6)">${letter}<circle cx="77.5" cy="76" r="6.6" fill="${dot}"/></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100"${rounded ? ' rx="22"' : ""} fill="${bg}"/>${body}</svg>`;
}

export function markDataUri(variant: BrandVariant, opts?: { rounded?: boolean }) {
  return `data:image/svg+xml;base64,${Buffer.from(markSvg(variant, opts)).toString("base64")}`;
}
