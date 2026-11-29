// Done / Doer "Full Stop" brand mark.
// Both apps use the same lowercase d. On Done the dot sits after it as a
// period (the job is finished). On Doer the dot sits on top of the stem, so
// the d reads as a person ready to go. Admin uses the Done layout in amber.

export type BrandVariant = "done" | "doer" | "admin";

export const BRAND_COLORS = {
  ink: "#0E1116",
  cobalt: "#2E5BFF",
  cobaltLight: "#5B82FF",
  amber: "#FFC53D",
  white: "#FFFFFF",
} as const;

export const BRAND: Record<BrandVariant, { bg: string; dot: string }> = {
  done: { bg: BRAND_COLORS.ink, dot: BRAND_COLORS.cobaltLight },
  doer: { bg: BRAND_COLORS.cobalt, dot: BRAND_COLORS.amber },
  admin: { bg: BRAND_COLORS.ink, dot: BRAND_COLORS.amber },
};

type MarkProps = {
  variant: BrandVariant;
  /** Draw the colored rounded tile behind the d. Off when the mark sits on the brand color already. */
  tile?: boolean;
  /** Play the loading animation (CSS in globals.css). */
  animated?: boolean;
  className?: string;
  title?: string;
};

export function Mark({ variant, tile = true, animated = false, className, title }: MarkProps) {
  const { bg, dot } = BRAND[variant];
  const d = BRAND_COLORS.white;
  const isDoer = variant === "doer";

  const letter = (
    <g className={animated && isDoer ? "brand-body" : undefined}>
      <circle cx="42" cy="60" r="17" fill="none" stroke={d} strokeWidth="11" />
      <rect x="53.5" y="30" width="11" height="52.5" rx="5.5" fill={d} />
    </g>
  );

  let content;
  if (isDoer) {
    content = (
      <g transform="translate(8,3)">
        {letter}
        <circle className={animated ? "brand-head" : undefined} cx="59" cy="18" r="7.6" fill={dot} />
      </g>
    );
  } else if (animated) {
    content = (
      <g transform="translate(-6,-6)">
        {letter}
        <circle className="brand-t1" cx="76" cy="77" r="4.4" fill={dot} />
        <circle className="brand-t2" cx="87" cy="77" r="4.4" fill={dot} />
        <circle className="brand-t3" cx="98" cy="77" r="4.4" fill={dot} />
      </g>
    );
  } else {
    content = (
      <g transform="translate(-1.5,-6)">
        {letter}
        <circle cx="77.5" cy="76" r="6.6" fill={dot} />
      </g>
    );
  }

  return (
    <svg
      viewBox="0 0 100 100"
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      xmlns="http://www.w3.org/2000/svg"
    >
      {tile && <rect width="100" height="100" rx="22" fill={bg} />}
      {content}
    </svg>
  );
}
