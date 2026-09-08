import Phaser from "phaser";
import type { TrackPoint } from "../config/testTrack";

export interface TerrainRenderOptions {
  fillColor: number;
  edgeColor: number;
  floorY: number;
}

export function drawTerrain(
  scene: Phaser.Scene,
  segments: TrackPoint[][],
  options: TerrainRenderOptions
): Phaser.GameObjects.Graphics {
  const graphics = scene.add.graphics();
  graphics.setDepth(1);

  for (const segment of segments) {
    if (segment.length < 2) continue;

    graphics.fillStyle(options.fillColor, 1);
    graphics.beginPath();
    graphics.moveTo(segment[0].x, segment[0].y);
    for (let i = 1; i < segment.length; i++) graphics.lineTo(segment[i].x, segment[i].y);
    graphics.lineTo(segment[segment.length - 1].x, options.floorY);
    graphics.lineTo(segment[0].x, options.floorY);
    graphics.closePath();
    graphics.fillPath();

    graphics.lineStyle(5, options.edgeColor, 1);
    graphics.beginPath();
    graphics.moveTo(segment[0].x, segment[0].y);
    for (let i = 1; i < segment.length; i++) graphics.lineTo(segment[i].x, segment[i].y);
    graphics.strokePath();
  }

  return graphics;
}
