import type Phaser from "phaser";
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
  const first = points[0];
  const x = first.x + geometry.wheelbase + geometry.startMargin;
  const from = x - geometry.wheelbase / 2 - geometry.wheelRadius;
  const to = x + geometry.wheelbase / 2 + geometry.wheelRadius;

  // Smallest y == highest ground the bike spans, so neither wheel starts buried.
  let highest = first.y;
  for (const p of points) {
    if (p.x >= from && p.x <= to) highest = Math.min(highest, p.y);
  }

  return { x, y: highest - geometry.clearance };
}

// Terrain is a CHAIN of separate rigid rectangles, one per point-to-point segment,
// not one continuous polygon. Where adjacent segments meet at different angles,
// thin rectangles leave a real physical notch at the seam — a resting or slow
// wheel can catch on it and sink in, which reads as one wheel dropping while the
// bike pivots around it (a real bug found by resting a bike with zero input on
// generated terrain and watching the rear wheel sink 30px while barely moving in
// x). `thickness` needs to be generous enough that the overlap between adjacent
// angled segments still covers the seam — 24 was not enough at the angle swings
// real generated terrain produces (verified fixed at 60).
export function buildTerrainFromSegments(
  matter: Phaser.Physics.Matter.MatterPhysics,
  segments: TrackPoint[][],
  thickness = 60
): void {
  for (const segment of segments) {
    for (let i = 0; i < segment.length - 1; i++) {
      const p1 = segment[i];
      const p2 = segment[i + 1];
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const length = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      const midX = (p1.x + p2.x) / 2;
      const midY = (p1.y + p2.y) / 2;

      matter.add.rectangle(midX, midY, length + 6, thickness, {
        isStatic: true,
        angle,
        label: "ground",
        friction: 1,
      });
    }
  }
}
