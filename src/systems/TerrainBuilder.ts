import type Phaser from "phaser";
import { TUNING } from "../config/tuning";
import type { TrackPoint } from "../config/testTrack";

export interface SpawnGeometry {
  wheelbase: number;
  wheelRadius: number;
  /** How far past the terrain's start to place the bike, beyond a full wheelbase. */
  startMargin: number;
  /** How high above the ground to drop the bike in from. */
  clearance: number;
}

/**
 * Where to drop the bike in at the start of a generated world.
 *
 * X needs a full wheelbase of margin past the terrain's first point: generated
 * terrain begins at x=0, so a spawn any closer leaves the REAR wheel (at
 * spawnX - wheelbase/2) hanging past the edge in freefall.
 *
 * Y must come from the terrain under the WHOLE bike, not from points[0]. Reading
 * points[0].y assumes the terrain is flat from x=0 to the spawn point; terrain
 * that climbs steeply out of the gate (an imported chart that rose 103px over the
 * first 190px, in the case that caught this) then spawns the bike underground.
 */
export function computeSpawn(points: TrackPoint[], geometry: SpawnGeometry): TrackPoint {
  const x = points[0].x + geometry.wheelbase + geometry.startMargin;
  return spawnAt(points, x, geometry);
}

/**
 * A drop-in point at world x: above the highest ground under the bike's whole
 * footprint, so neither wheel starts buried. Used for the start and for
 * mid-ride checkpoints after a crash.
 */
export function spawnAt(
  points: TrackPoint[],
  x: number,
  geometry: Pick<SpawnGeometry, "wheelbase" | "wheelRadius" | "clearance">
): TrackPoint {
  const from = x - geometry.wheelbase / 2 - geometry.wheelRadius;
  const to = x + geometry.wheelbase / 2 + geometry.wheelRadius;

  // Smallest y == highest ground the bike spans.
  let highest = Infinity;
  for (const p of points) {
    if (p.x >= from && p.x <= to) highest = Math.min(highest, p.y);
  }
  if (!Number.isFinite(highest)) {
    // Footprint falls between points (sparse terrain) — use the nearest one.
    const nearest = points.reduce((best, p) => (Math.abs(p.x - x) < Math.abs(best.x - x) ? p : best));
    highest = nearest.y;
  }

  return { x, y: highest - geometry.clearance };
}

// Terrain is a CHAIN of separate rigid rectangles, one per point-to-point segment,
// not one continuous polygon.
//
// Each rectangle hangs BELOW its segment, top face flush with the drawn line.
// They used to be centred on the line, which put the ridden surface half a
// thickness (30px) above what the player sees, and at every convex corner left
// the raised faces' ends sticking up as a notch with a sharp corner. On the old,
// heavily smoothed terrain that was tolerable; on chart terrain — a corner at
// every trading day — the notches kicked the bike into the air several times a
// second (measured: both wheels resting 64px above the line instead of 34, and
// 45% of the ride airborne on gentle ground).
//
// Flush faces meet exactly at each shared vertex, so a convex corner is a clean
// corner and a concave one just overlaps underground. `thickness` only has to
// stop a hard landing tunnelling through.
export function buildTerrainFromSegments(
  matter: Phaser.Physics.Matter.MatterPhysics,
  segments: TrackPoint[][],
  thickness = 80
): void {
  for (const segment of segments) {
    for (let i = 0; i < segment.length - 1; i++) {
      const p1 = segment[i];
      const p2 = segment[i + 1];
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const length = Math.hypot(dx, dy);
      if (length === 0) continue;
      const angle = Math.atan2(dy, dx);
      // Unit normal pointing into the ground (y is down, so "below" a rightward segment).
      const nx = -dy / length;
      const ny = dx / length;
      const midX = (p1.x + p2.x) / 2 + (nx * thickness) / 2;
      const midY = (p1.y + p2.y) / 2 + (ny * thickness) / 2;

      matter.add.rectangle(midX, midY, length + 2, thickness, {
        isStatic: true,
        angle,
        label: "ground",
        friction: TUNING.WORLD.GROUND_FRICTION,
      });
    }
  }
}
