import { describe, expect, it } from "vitest";
import { TUNING } from "../config/tuning";
import { computeScore } from "./Scoring";

const S = TUNING.SCORING;
const clean = { distancePct: 1, trickPoints: 0, coins: 0, crashes: 0 };

describe("computeScore", () => {
  it("pays DISTANCE_POINTS for a clean full run with nothing else", () => {
    expect(computeScore(clean)).toBe(S.DISTANCE_POINTS);
  });

  it("scales linearly with distance", () => {
    expect(computeScore({ ...clean, distancePct: 0.5 })).toBe(S.DISTANCE_POINTS / 2);
  });

  it("adds trick points and coins on top of distance", () => {
    const score = computeScore({ ...clean, trickPoints: 900, coins: 10 });
    expect(score).toBe(S.DISTANCE_POINTS + 900 + 10 * S.COIN_POINTS);
  });

  it("penalizes crashes", () => {
    const crashed = computeScore({ ...clean, crashes: 1 });
    expect(computeScore(clean) - crashed).toBe(S.CRASH_PENALTY);
  });

  it("never returns a negative score", () => {
    expect(computeScore({ ...clean, distancePct: 0.01, crashes: 3 })).toBe(0);
  });

  it("clamps distance so an overshoot past the finish can't pay extra", () => {
    expect(computeScore({ ...clean, distancePct: 1.2 })).toBe(S.DISTANCE_POINTS);
  });

  it("pays the featured multiplier on what was earned", () => {
    const plain = computeScore({ ...clean, trickPoints: 600 });
    const featured = computeScore({ ...clean, trickPoints: 600, featured: true });
    expect(featured).toBe(Math.round(plain * S.FEATURED_MULTIPLIER));
  });

  it("does not turn a wiped-out run into points via the multiplier", () => {
    expect(computeScore({ ...clean, distancePct: 0.02, crashes: 3, featured: true })).toBe(0);
  });
});
