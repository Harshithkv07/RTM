import { TUNING } from "../config/tuning";
import type { TerrainPoint } from "./TerrainGenerator";

export type Difficulty = "EASY" | "MEDIUM" | "HARD" | "INSANE";

/** Ground height at world x, interpolated along the terrain polyline. */
export function groundYAt(points: TerrainPoint[], x: number): number {
  if (points.length === 0) return 0;
  if (x <= points[0].x) return points[0].y;
  const last = points[points.length - 1];
  if (x >= last.x) return last.y;

  // Points are evenly spaced, so the segment can be found directly rather than searched.
  const spacing = (last.x - points[0].x) / (points.length - 1);
  const i = Math.min(points.length - 2, Math.floor((x - points[0].x) / spacing));
  const a = points[i];
  const b = points[i + 1];
  const t = (x - a.x) / (b.x - a.x || 1);
  return a.y + (b.y - a.y) * t;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Mar 2020" for a unix timestamp (seconds). UTC: every exchange's session opens on the same UTC date. */
export function monthLabel(t: number): string {
  const d = new Date(t * 1000);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** "16 Mar 2020" for a unix timestamp (seconds). */
export function dayLabel(t: number): string {
  const d = new Date(t * 1000);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** Indices of the first close in each calendar month, skipping the very first close. */
export function monthStartIndices(times: number[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < times.length; i++) {
    const a = new Date(times[i - 1] * 1000);
    const b = new Date(times[i] * 1000);
    if (a.getUTCMonth() !== b.getUTCMonth() || a.getUTCFullYear() !== b.getUTCFullYear()) out.push(i);
  }
  return out;
}

/** Linear interpolation into a series at a fractional index. */
export function valueAt(values: number[], index: number): number {
  if (values.length === 0) return 0;
  const i = Math.max(0, Math.min(values.length - 1, index));
  const i0 = Math.floor(i);
  const i1 = Math.min(values.length - 1, i0 + 1);
  return values[i0] + (values[i1] - values[i0]) * (i - i0);
}

/** Absolute slope, in degrees, of every segment of the polyline. */
export function segmentSlopesDeg(points: TerrainPoint[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < points.length; i++) {
    const dx = points[i].x - points[i - 1].x;
    const dy = points[i].y - points[i - 1].y;
    out.push(Math.abs((Math.atan2(dy, dx) * 180) / Math.PI));
  }
  return out;
}

export interface TerrainRating {
  difficulty: Difficulty;
  /** The demand score the label is read from — see rateTerrain. */
  score: number;
  /** Percent of the ground that is a climb at (or near) the climb cap. */
  capClimbPct: number;
  /** Percent of the ground that is a descent steeper than the steep-drop threshold. */
  steepDropPct: number;
}

/**
 * Difficulty read off the terrain itself, from the two things that actually
 * end rides: sustained climbs at the cap (where a bike runs out of momentum
 * and rolls back) and steep drops (where landings go wrong). Steep drops are
 * weighted double — a stall costs time, a bad landing costs a life.
 *
 * Every chart is fitted so an ordinary day is equally steep, so "slope in
 * general" can't separate maps; how much of the ride is spent in these two
 * situations can.
 */
export function rateTerrain(
  points: TerrainPoint[],
  maxClimbDeg: number = TUNING.TERRAIN.MAX_CLIMB_DEG
): TerrainRating {
  const D = TUNING.DIFFICULTY;
  // The map's OWN cap: a map with a gentler override still spends its climbs at
  // its own ceiling, and rating it against the shared one made it look easy.
  const climbDeg = maxClimbDeg - D.CAP_TOLERANCE_DEG;
  let capClimbs = 0;
  let steepDrops = 0;
  const segments = Math.max(1, points.length - 1);
  for (let i = 1; i < points.length; i++) {
    // y is down, so a climb has negative dy.
    const deg = (Math.atan2(points[i - 1].y - points[i].y, points[i].x - points[i - 1].x) * 180) / Math.PI;
    if (deg >= climbDeg) capClimbs++;
    else if (-deg >= D.STEEP_DROP_DEG) steepDrops++;
  }
  const capClimbPct = (capClimbs / segments) * 100;
  const steepDropPct = (steepDrops / segments) * 100;
  const score = capClimbPct + D.DROP_WEIGHT * steepDropPct;
  const difficulty: Difficulty =
    score <= D.EASY ? "EASY" : score <= D.MEDIUM ? "MEDIUM" : score <= D.HARD ? "HARD" : "INSANE";
  return { difficulty, score, capClimbPct, steepDropPct };
}
