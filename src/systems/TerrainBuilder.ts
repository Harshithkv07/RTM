import type Phaser from "phaser";
import type { TrackPoint } from "../config/testTrack";

export function buildTerrainFromSegments(
  matter: Phaser.Physics.Matter.MatterPhysics,
  segments: TrackPoint[][],
  thickness = 24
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

      matter.add.rectangle(midX, midY, length + 2, thickness, {
        isStatic: true,
        angle,
        label: "ground",
        friction: 1,
      });
    }
  }
}
