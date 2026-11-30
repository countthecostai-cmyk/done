import { formatCents } from "./format";
import { minOfferCents } from "./shared/pricing";
import type { TaskType } from "./shared/database.types";

/** Customers name their own price (0018); show the lowest offer allowed. */
export function priceHint(t: TaskType): string {
  return `Offers from ${formatCents(minOfferCents(t))}`;
}
