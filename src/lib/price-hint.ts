import { formatCents } from "./format";
import type { TaskType } from "./shared/database.types";

export function priceHint(t: TaskType): string {
  const base = formatCents(t.base_price_cents);
  if ((t.pricing_model === "hourly" || t.pricing_model === "quantity" || t.pricing_model === "distance") && t.price_per_unit_cents) {
    return `${base} + ${formatCents(t.price_per_unit_cents)}/${t.unit_label ?? "unit"}`;
  }
  if (t.pricing_model === "doer_quote" || t.pricing_model === "custom_quote") return "Quoted";
  return base;
}
