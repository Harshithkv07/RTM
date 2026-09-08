import { TUNING } from "../config/tuning";

export interface RideStats {
  distancePct: number; // 0..1
  airTimeMs: number;
  crashes: number;
}

export function computeScore(stats: RideStats): number {
  const distanceScore = stats.distancePct * 100;
  const airBonus = (stats.airTimeMs / 1000) * TUNING.SCORING.AIR_TIME_BONUS_PER_SECOND;
  const crashPenalty = stats.crashes * TUNING.SCORING.CRASH_PENALTY;
  return Math.max(0, Math.round(distanceScore + airBonus - crashPenalty));
}
