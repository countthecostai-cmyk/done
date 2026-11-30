import { formatCents } from "./format";
import { suggestedOfferCents } from "./shared/pricing";
import type { TaskType } from "./shared/database.types";

/** Customers name their own price (0018); show a fair starting point. */
export function priceHint(t: TaskType): string {
  return `About ${formatCents(suggestedOfferCents(t, null, 0))}`;
}
