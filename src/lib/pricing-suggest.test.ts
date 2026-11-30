import { describe, expect, it } from "vitest";
import { suggestedOfferCents, MAX_OFFER_CENTS } from "./pricing";

const flat = { pricing_model: "flat" as const, base_price_cents: 1200, min_price_cents: 1200, price_per_unit_cents: null };
const hourly = { pricing_model: "hourly" as const, base_price_cents: 500, min_price_cents: 1500, price_per_unit_cents: 1500 };

describe("suggestedOfferCents", () => {
  it("rounds a flat estimate up to the next $5", () => {
    expect(suggestedOfferCents(flat, null, 0)).toBe(1500);
  });
  it("scales hourly work by quantity and adds extras", () => {
    expect(suggestedOfferCents(hourly, 2, 300)).toBe(4000); // $5 + 2 x $15 + $3 = $38, rounded to $40
  });
  it("prefers the market price when there is one", () => {
    expect(suggestedOfferCents(flat, null, 0, 4200)).toBe(4500);
  });
  it("never goes below the minimum or above the maximum", () => {
    expect(suggestedOfferCents({ ...flat, min_price_cents: 2000 }, null, 0)).toBe(2000);
    expect(suggestedOfferCents(flat, null, 0, MAX_OFFER_CENTS * 2)).toBe(MAX_OFFER_CENTS);
  });
  it("has a sane default with no task type", () => {
    expect(suggestedOfferCents(null, null, 0)).toBe(1000);
  });
});
