import { describe, expect, it } from "vitest";
import { doerTier, hasPriorityAccess, nextTier } from "./doer-tier";

describe("doerTier (mirrors doer_tier() in 0017)", () => {
  it("matches the database ladder", () => {
    expect(doerTier(0, null)).toBe("new");
    expect(doerTier(3, 4.0)).toBe("rising");
    expect(doerTier(10, 4.7)).toBe("trusted");
    expect(doerTier(10, 4.6)).toBe("rising");
    expect(doerTier(50, 4.9)).toBe("top");
    expect(doerTier(50, 4.75)).toBe("trusted");
  });

  it("treats no ratings yet as passing the rating bar", () => {
    expect(doerTier(10, null)).toBe("trusted");
  });

  it("gives priority access to Trusted and Top only", () => {
    expect(hasPriorityAccess("new")).toBe(false);
    expect(hasPriorityAccess("rising")).toBe(false);
    expect(hasPriorityAccess("trusted")).toBe(true);
    expect(hasPriorityAccess("top")).toBe(true);
  });

  it("counts paid jobs to the next tier", () => {
    expect(nextTier(0, null)).toEqual({ tier: "rising", jobsToGo: 3 });
    expect(nextTier(4, 5)).toEqual({ tier: "trusted", jobsToGo: 6 });
    expect(nextTier(60, 5)).toBeNull();
  });
});
