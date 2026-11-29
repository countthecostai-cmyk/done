import { BRAND, Mark, type BrandVariant } from "./Mark";
import { Wordmark } from "./Wordmark";

const CAPTIONS: Record<BrandVariant, string> = {
  done: "Need something done?",
  doer: "Find work nearby.",
  admin: "Loading admin",
};

// Full-screen animated loading screen.
// Done: three typing dots collapse into one period. Doer: the head dot hops.
export function BrandLoader({ variant }: { variant: BrandVariant }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-5"
      style={{ background: BRAND[variant].bg }}
    >
      <Mark variant={variant} tile={false} animated className="h-28 w-28" />
      <Wordmark variant={variant} tone="dark" className="text-4xl leading-none" />
      <p className="text-sm text-white/70">{CAPTIONS[variant]}</p>
      <span className="sr-only">Loading</span>
    </div>
  );
}
