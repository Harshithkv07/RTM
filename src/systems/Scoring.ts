import { TUNING } from "../config/tuning";

export interface RideStats {
  distancePct: number; // 0..1
  airTimeMs: number;
  crashes: number;
  /** True when this is the week's featured map, which pays a bonus multiplier. */
  featured?: boolean;
}

export function computeScore(stats: RideStats): number {
  const distanceScore = stats.distancePct * 100;
  const airBonus = (stats.airTimeMs / 1000) * TUNING.SCORING.AIR_TIME_BONUS_PER_SECOND;
  const crashPenalty = stats.crashes * TUNING.SCORING.CRASH_PENALTY;

  // Multiplier applies to what you earned, after the crash penalty — so the
  // featured week rewards riding well, not just showing up.
  const base = Math.max(0, distanceScore + airBonus - crashPenalty);
  const multiplier = stats.featured ? TUNING.SCORING.FEATURED_MULTIPLIER : 1;
  return Math.round(base * multiplier);
}
