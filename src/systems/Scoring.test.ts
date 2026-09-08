import { describe, expect, it } from "vitest";
import { TUNING } from "../config/tuning";
import { computeScore } from "./Scoring";

describe("computeScore", () => {
  it("scores a clean full run as roughly 100 with no bonuses or penalties", () => {
    expect(computeScore({ distancePct: 1, airTimeMs: 0, crashes: 0 })).toBe(100);
  });

  it("scales linearly with distance", () => {
    expect(computeScore({ distancePct: 0.5, airTimeMs: 0, crashes: 0 })).toBe(50);
  });

  it("rewards air time", () => {
    const grounded = computeScore({ distancePct: 0.5, airTimeMs: 0, crashes: 0 });
    const airborne = computeScore({ distancePct: 0.5, airTimeMs: 2000, crashes: 0 });
    expect(airborne).toBeGreaterThan(grounded);
    expect(airborne - grounded).toBe(2 * TUNING.SCORING.AIR_TIME_BONUS_PER_SECOND);
  });

  it("penalizes crashes", () => {
    const clean = computeScore({ distancePct: 1, airTimeMs: 0, crashes: 0 });
    const crashed = computeScore({ distancePct: 1, airTimeMs: 0, crashes: 1 });
    expect(crashed).toBeLessThan(clean);
    expect(clean - crashed).toBe(TUNING.SCORING.CRASH_PENALTY);
  });

  it("never returns a negative score", () => {
    expect(computeScore({ distancePct: 0.05, airTimeMs: 0, crashes: 5 })).toBe(0);
  });

  it("pays the featured multiplier on what was earned", () => {
    const plain = computeScore({ distancePct: 1, airTimeMs: 2000, crashes: 0 });
    const featured = computeScore({ distancePct: 1, airTimeMs: 2000, crashes: 0, featured: true });
    expect(featured).toBe(Math.round(plain * TUNING.SCORING.FEATURED_MULTIPLIER));
  });

  it("does not turn a wiped-out run into points via the multiplier", () => {
    expect(computeScore({ distancePct: 0.02, airTimeMs: 0, crashes: 3, featured: true })).toBe(0);
  });
});
