/**
 * Display-only pricing preview for old fixed-price tasks (new tasks are
 * priced by the Customer's offer, 0018). The AUTHORITATIVE calculation lives in the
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

/** Done's cut of the task price, taken from the Doer's side. Mirrors platform_fee_rate() in 0018_task_offers.sql. */
export const PLATFORM_FEE_RATE = 0.15;

/**
 * Customer offers (0018): the Customer names their price, at least the task
 * type's minimum (task_types.min_price_cents, never below
 * MIN_OFFER_FLOOR_CENTS). Doers can counter. Mirrors min_offer_floor_cents(),
 * max_offer_cents() and max_counter_rounds() in 0018 for display only; the
 * database enforces them.
 */
export const MIN_OFFER_FLOOR_CENTS = 1000;
export const MAX_OFFER_CENTS = 1_000_000;
export const MAX_COUNTER_ROUNDS = 3;

export function minOfferCents(taskType: { min_price_cents: number } | null | undefined): number {
  return Math.max(taskType?.min_price_cents ?? 0, MIN_OFFER_FLOOR_CENTS);
}

/** Parse a dollar amount typed by a person ("45", "$45.50", "1,200") into cents. NaN if invalid. */
export function dollarsToCents(input: string | number | null | undefined): number {
  if (input === null || input === undefined) return NaN;
  const cleaned = String(input).replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return NaN;
  return Math.round(parseFloat(cleaned) * 100);
}

export function splitFee(priceCents: number): {
  platformFeeCents: number;
  doerPayoutCents: number;
} {
  // Integer math so the display matches the database exactly (no float drift).
  const platformFeeCents = Math.floor((priceCents * Math.round(PLATFORM_FEE_RATE * 100)) / 100);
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

export function estimateServiceFeeCents(priceCents: number, isPlusMember: boolean): number {
  if (isPlusMember || priceCents <= 0) return 0;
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

/**
 * Starting number for the offer box, so Customers don't have to guess.
 * Uses the typical agreed price for this task type when there's enough
 * history (suggested_offers() in 0020), otherwise an estimate from the task
 * type's own prices, quantity and extras. Rounded up to the next $5, never
 * below the minimum offer or above the maximum.
 */
export function suggestedOfferCents(
  taskType: (TaskTypeForPricing & { min_price_cents: number }) | null | undefined,
  quantity: number | null,
  addonTotalCents: number,
  marketCents?: number | null
): number {
  if (!taskType) return MIN_OFFER_FLOOR_CENTS;
  const minimum = minOfferCents(taskType);
  let base: number;
  if (marketCents && marketCents > 0) {
    // Market prices are for a typical job; scale for extras only.
    base = marketCents + addonTotalCents;
  } else {
    base = estimatePriceCents(taskType, quantity, addonTotalCents);
  }
  const rounded = Math.ceil(Math.max(base, minimum) / 500) * 500;
  return Math.min(Math.max(rounded, minimum), MAX_OFFER_CENTS);
}
