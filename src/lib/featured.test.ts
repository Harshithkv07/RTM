import { describe, expect, it } from "vitest";
import { featuredIndexForWeek, getFeaturedId, isoWeekKey } from "./featured";
import { PRESETS } from "../data/presets";

const IDS = PRESETS.map((p) => p.id);

describe("isoWeekKey", () => {
  it("gives every day of the same week the same key", () => {
    // Mon 9 Feb 2026 through Sun 15 Feb 2026.
    const keys = [9, 10, 11, 12, 13, 14, 15].map((d) => isoWeekKey(new Date(Date.UTC(2026, 1, d))));
    expect(new Set(keys).size).toBe(1);
  });

  it("rolls over to a new key on Monday", () => {
    const sunday = isoWeekKey(new Date(Date.UTC(2026, 1, 15)));
    const monday = isoWeekKey(new Date(Date.UTC(2026, 1, 16)));
    expect(monday).not.toBe(sunday);
  });

  it("handles the year boundary using ISO rules", () => {
    // 1 Jan 2026 is a Thursday, so it belongs to week 1 of 2026.
    expect(isoWeekKey(new Date(Date.UTC(2026, 0, 1)))).toBe("2026-W01");
    // 31 Dec 2025 is the Wednesday of that same ISO week.
    expect(isoWeekKey(new Date(Date.UTC(2025, 11, 31)))).toBe("2026-W01");
  });
});

describe("featuredIndexForWeek", () => {
  it("stays in range", () => {
    for (let w = 1; w <= 53; w++) {
      const idx = featuredIndexForWeek(`2026-W${String(w).padStart(2, "0")}`, IDS.length);
      expect(idx).toBeGreaterThanOrEqual(0);
      expect(idx).toBeLessThan(IDS.length);
    }
  });

  it("is stable for the same week and varies across weeks", () => {
    expect(featuredIndexForWeek("2026-W07", 10)).toBe(featuredIndexForWeek("2026-W07", 10));
    const picks = new Set(
      Array.from({ length: 20 }, (_, i) => featuredIndexForWeek(`2026-W${String(i + 1).padStart(2, "0")}`, 10))
    );
    // Not a great rotation if 20 consecutive weeks only ever pick one or two maps.
    expect(picks.size).toBeGreaterThan(3);
  });

  it("never divides by zero on an empty list", () => {
    expect(featuredIndexForWeek("2026-W07", 0)).toBe(0);
  });
});

describe("getFeaturedId", () => {
  it("always returns one of the real map ids", () => {
    const id = getFeaturedId(IDS, new Date(Date.UTC(2026, 1, 11)));
    expect(IDS).toContain(id);
  });

  it("returns undefined when there are no maps", () => {
    expect(getFeaturedId([])).toBeUndefined();
  });
});
