/**
 * Doer tier badges. Only jobs paid through Done count.
 *
 * Display-only mirror of doer_tier() and is_priority_doer() in
 * supabase/migrations/0017_keep_jobs_on_done.sql, which are authoritative
 * (priority access is enforced by row-level security). Change both in the
 * same commit.
 */

export type DoerTier = "new" | "rising" | "trusted" | "top";

export const TIER_RULES: Record<Exclude<DoerTier, "new">, { minPaidJobs: number; minRating: number | null }> = {
  rising: { minPaidJobs: 3, minRating: null },
  trusted: { minPaidJobs: 10, minRating: 4.7 },
  top: { minPaidJobs: 50, minRating: 4.8 },
};

/** Minutes a new task is shown only to Trusted and Top Doers (doer_priority_window). */
export const PRIORITY_WINDOW_MINUTES = 2;
/** Hours a rebooked task is offered only to the chosen Doer (rebook_offer_interval). */
export const REBOOK_OFFER_HOURS = 2;

export const TIER_LABELS: Record<DoerTier, string> = {
  new: "New Doer",
  rising: "Rising Doer",
  trusted: "Trusted Doer",
  top: "Top Doer",
};

export function doerTier(paidJobs: number, ratingAvg: number | null): DoerTier {
  const rating = ratingAvg ?? 5;
  if (paidJobs >= TIER_RULES.top.minPaidJobs && rating >= TIER_RULES.top.minRating!) return "top";
  if (paidJobs >= TIER_RULES.trusted.minPaidJobs && rating >= TIER_RULES.trusted.minRating!) return "trusted";
  if (paidJobs >= TIER_RULES.rising.minPaidJobs) return "rising";
  return "new";
}

export function hasPriorityAccess(tier: DoerTier): boolean {
  return tier === "trusted" || tier === "top";
}

/** The next tier up and how many more paid jobs it needs (rating aside). */
export function nextTier(paidJobs: number, ratingAvg: number | null): { tier: DoerTier; jobsToGo: number } | null {
  const current = doerTier(paidJobs, ratingAvg);
  const order: DoerTier[] = ["new", "rising", "trusted", "top"];
  const next = order[order.indexOf(current) + 1] as Exclude<DoerTier, "new"> | undefined;
  if (!next) return null;
  return { tier: next, jobsToGo: Math.max(TIER_RULES[next].minPaidJobs - paidJobs, 0) };
}
