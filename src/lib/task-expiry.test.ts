import { describe, expect, it } from "vitest";
import { isOverdueForExpiry, timeUntilExpiry, TASK_EXPIRY_HOURS } from "@/lib/task-expiry";

const now = new Date("2026-12-01T12:00:00Z");

describe("TASK_EXPIRY_HOURS", () => {
  it("matches the growth plan's 24 hours", () => {
    expect(TASK_EXPIRY_HOURS).toBe(24);
  });
});

describe("isOverdueForExpiry", () => {
  const base = { status: "matching", doer_id: null, expires_at: "2026-12-01T11:59:00Z" };

  it("flags an unclaimed open task past its expiry", () => {
    expect(isOverdueForExpiry(base, now)).toBe(true);
  });

  it("ignores a task that still has time left", () => {
    expect(isOverdueForExpiry({ ...base, expires_at: "2026-12-01T13:00:00Z" }, now)).toBe(false);
  });

  it("never expires a claimed task or one outside the open pool", () => {
    expect(isOverdueForExpiry({ ...base, doer_id: "d1" }, now)).toBe(false);
    expect(isOverdueForExpiry({ ...base, status: "accepted" }, now)).toBe(false);
  });

  it("ignores a task with no expiry stamped", () => {
    expect(isOverdueForExpiry({ ...base, expires_at: null }, now)).toBe(false);
  });
});

describe("timeUntilExpiry", () => {
  it("reads in hours, then minutes", () => {
    expect(timeUntilExpiry("2026-12-02T11:30:00Z", now)).toBe("23 hours");
    expect(timeUntilExpiry("2026-12-01T13:00:00Z", now)).toBe("1 hour");
    expect(timeUntilExpiry("2026-12-01T12:45:00Z", now)).toBe("45 minutes");
    expect(timeUntilExpiry("2026-12-01T12:01:30Z", now)).toBe("1 minute");
  });

  it("never shows a negative time", () => {
    expect(timeUntilExpiry("2026-12-01T11:00:00Z", now)).toBe("less than a minute");
  });

  it("returns null without an expiry", () => {
    expect(timeUntilExpiry(null, now)).toBeNull();
  });
});
