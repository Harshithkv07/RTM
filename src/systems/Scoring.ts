import { TUNING } from "../config/tuning";

export interface RideStats {
  distancePct: number; // 0..1
  /** Points already banked by the trick system, streak multipliers included. */
  trickPoints: number;
  coins: number;
  crashes: number;
  /** True when this is the week's featured map, which pays a bonus multiplier. */
  featured?: boolean;
}

/**
 * Distance is the floor a clean run earns; tricks are where the score is made.
 * A full map is worth DISTANCE_POINTS, which a handful of flips on a good
 * streak overtakes — the incentive is to ride with style, not just to arrive.
 */
export function computeScore(stats: RideStats): number {
  const S = TUNING.SCORING;
  const distanceScore = Math.min(1, Math.max(0, stats.distancePct)) * S.DISTANCE_POINTS;
  const coinScore = stats.coins * S.COIN_POINTS;
  const crashPenalty = stats.crashes * S.CRASH_PENALTY;

  // Multiplier applies to what you earned, after the crash penalty — so the
  // featured week rewards riding well, not just showing up.
  const base = Math.max(0, distanceScore + stats.trickPoints + coinScore - crashPenalty);
  const multiplier = stats.featured ? S.FEATURED_MULTIPLIER : 1;
  return Math.round(base * multiplier);
}
