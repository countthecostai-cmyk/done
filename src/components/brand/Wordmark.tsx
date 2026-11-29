import { BRAND_COLORS, type BrandVariant } from "./Mark";

type WordmarkProps = {
  variant: BrandVariant;
  /** "light" for white backgrounds, "dark" for the brand-colored loading screen. */
  tone?: "light" | "dark";
  className?: string;
};

// "done." keeps its period (finished). "doer" has none: its dot lives on the icon's head.
export function Wordmark({ variant, tone = "light", className = "" }: WordmarkProps) {
  const text = tone === "light" ? BRAND_COLORS.ink : BRAND_COLORS.white;
  const period = variant === "admin" ? "#D98E00" : tone === "light" ? BRAND_COLORS.cobalt : BRAND_COLORS.cobaltLight;
  return (
    <span
      className={`font-brand font-extrabold tracking-[-0.045em] ${className}`}
      style={{ color: text }}
    >
      {variant === "doer" ? (
        "doer"
      ) : (
        <>
          done<span style={{ color: tone === "dark" && variant === "admin" ? BRAND_COLORS.amber : period }}>.</span>
        </>
      )}
      {variant === "admin" && (
        <span className="ml-1.5 font-sans text-[0.55em] font-medium tracking-normal opacity-60">admin</span>
      )}
    </span>
  );
}
