/**
 * Display-only pricing preview. The AUTHORITATIVE calculation lives in the
 * database (compute_task_pricing + the tasks_recompute_pricing trigger in
 * supabase/migrations/0002_functions_rls.sql), which recomputes price_cents
 * on every insert/update from task_type + quantity + addons — a client
 * cannot make the two disagree. This module exists only so the UI can show
 * an estimate before submitting; never treat its output as final.
 */

export type PricingModel =
  | "flat"
  | "hourly"
  | "quantity"
  | "distance"
  | "doer_quote"
  | "custom_quote"
  | "minimum_charge";

export interface TaskTypeForPricing {
  pricing_model: PricingModel;
  base_price_cents: number;
  min_price_cents: number;
  price_per_unit_cents: number | null;
}

export function estimatePriceCents(
  taskType: TaskTypeForPricing,
  quantity: number | null,
  addonTotalCents: number
): number {
  let price: number;
  switch (taskType.pricing_model) {
    case "flat":
      price = taskType.base_price_cents;
      break;
    case "hourly":
    case "quantity":
    case "distance":
      price =
        taskType.base_price_cents +
        (taskType.price_per_unit_cents ?? 0) * Math.max(quantity ?? 1, 0);
      break;
    default:
      price = taskType.base_price_cents;
  }
  price += addonTotalCents;
  return Math.max(price, taskType.min_price_cents);
}

export const PLATFORM_FEE_RATE = 0.2;

export function splitFee(priceCents: number): {
  platformFeeCents: number;
  doerPayoutCents: number;
} {
  const platformFeeCents = Math.floor(priceCents * PLATFORM_FEE_RATE);
  return { platformFeeCents, doerPayoutCents: priceCents - platformFeeCents };
}

export function formatCents(cents: number, currency = "usd"): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(cents / 100);
}

/**
 * Stripe's own minimum charge amount for a USD Checkout session. A task
 * discounted close to (or to) zero must never produce a session Stripe
 * would reject outright — the charge is floored here instead.
 */
export const MIN_CHARGE_CENTS = 50;

/**
 * Customer service fee, charged on top of the task price (never the tip) and
 * kept 100% by Done; the Doer's split is unaffected. Done Plus members pay
 * none. AUTHORITATIVE values live in the database (service_fee_rate,
 * service_fee_min_cents, compute_service_fee_cents in
 * supabase/migrations/0016_service_fee_done_plus.sql) and are stamped on the
 * task as service_fee_cents; these mirror them for display. Change both in
 * the same commit.
 */
export const SERVICE_FEE_RATE = 0.08;
export const SERVICE_FEE_MIN_CENTS = 200;

/** Done Plus: $9.99 a month. No service fee, priority matching, 5% credit back. */
export const PLUS_PRICE_CENTS = 999;
/** Mirrors plus_credit_rate() in 0016. */
export const PLUS_CREDIT_RATE = 0.05;

/**
 * Repeat customer-Doer pairs (the customer has already paid this Doer
 * through Done) pay a lower service fee. Mirrors repeat_service_fee_rate()
 * and repeat_service_fee_min_cents() in 0017_keep_jobs_on_done.sql.
 */
export const REPEAT_SERVICE_FEE_RATE = 0.04;
export const REPEAT_SERVICE_FEE_MIN_CENTS = 100;

export function estimateServiceFeeCents(
  priceCents: number,
  isPlusMember: boolean,
  isRepeatPair = false
): number {
  if (isPlusMember || priceCents <= 0) return 0;
  if (isRepeatPair) {
    return Math.max(Math.round(priceCents * REPEAT_SERVICE_FEE_RATE), REPEAT_SERVICE_FEE_MIN_CENTS);
  }
  return Math.max(Math.round(priceCents * SERVICE_FEE_RATE), SERVICE_FEE_MIN_CENTS);
}

/** Credit a Plus member earns back on a paid task (mirrors award_plus_credit). */
export function plusCreditCents(priceCents: number): number {
  return Math.max(Math.floor(priceCents * PLUS_CREDIT_RATE), 0);
}

/** The optional extras on a charge beyond price, tip and promo. */
export interface ChargeExtras {
  /** tasks.service_fee_cents */
  serviceFeeCents?: number;
  /** tasks.credit_applied_cents (Done Plus credit) */
  creditCents?: number;
}

/**
 * Total actually charged to the Requester:
 *   price + service fee + tip - promo discount - Plus credit.
 * Tip is 100% Doer-owned and never subject to the platform fee split — see
 * 0006_messaging_tips_availability_moderation.sql. A promo discount and Plus
 * credit come entirely out of Done's share, never the Doer's payout — see
 * 0011_promotions.sql and 0016_service_fee_done_plus.sql.
 */
export function totalChargeCents(
  priceCents: number,
  tipCents: number,
  discountCents = 0,
  extras: ChargeExtras = {}
): number {
  const raw =
    priceCents +
    Math.max(extras.serviceFeeCents ?? 0, 0) +
    Math.max(tipCents, 0) -
    Math.max(discountCents, 0) -
    Math.max(extras.creditCents ?? 0, 0);
  return Math.max(raw, MIN_CHARGE_CENTS);
}

/** What the Doer actually receives for a task: their fee-split payout + 100% of the tip. Never reduced by a promo discount, service fee or Plus credit. */
export function totalDoerPayoutCents(doerPayoutCents: number, tipCents: number): number {
  return doerPayoutCents + Math.max(tipCents, 0);
}

export function formatChargeBreakdown(
  priceCents: number,
  tipCents: number,
  currency = "usd",
  discountCents = 0,
  extras: ChargeExtras = {}
): string {
  const fee = extras.serviceFeeCents ?? 0;
  const credit = extras.creditCents ?? 0;
  if (tipCents <= 0 && discountCents <= 0 && fee <= 0 && credit <= 0) {
    return formatCents(priceCents, currency);
  }
  const parts = [formatCents(priceCents, currency)];
  if (fee > 0) parts.push(`+ ${formatCents(fee, currency)} service fee`);
  if (discountCents > 0) parts.push(`- ${formatCents(discountCents, currency)} promo`);
  if (credit > 0) parts.push(`- ${formatCents(credit, currency)} Plus credit`);
  if (tipCents > 0) parts.push(`+ ${formatCents(tipCents, currency)} tip`);
  return `${parts.join(" ")} = ${formatCents(
    totalChargeCents(priceCents, tipCents, discountCents, extras),
    currency
  )}`;
}
