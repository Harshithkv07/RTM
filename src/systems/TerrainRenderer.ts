import Phaser from "phaser";
import type { TrackPoint } from "../config/testTrack";

export interface TerrainRenderOptions {
  fillColor: number;
  edgeColor: number;
  floorY: number;
}

const EDGE_WIDTH = 4;
const GLOW_WIDTH = 16;
const GLOW_ALPHA = 0.18;

/**
 * The chart as ground: a dark fill with the price line along the top, glowing
 * slightly in the map's colour — the line is the thing players should be
 * reading, so it's the brightest thing on screen after the bike.
 */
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

    for (const [width, alpha] of [
      [GLOW_WIDTH, GLOW_ALPHA],
      [EDGE_WIDTH, 1],
    ] as const) {
      graphics.lineStyle(width, options.edgeColor, alpha);
      graphics.beginPath();
      graphics.moveTo(segment[0].x, segment[0].y);
      for (let i = 1; i < segment.length; i++) graphics.lineTo(segment[i].x, segment[i].y);
      graphics.strokePath();
    }
  }

  return graphics;
}

export interface DateMarker {
  x: number;
  groundY: number;
  label: string;
  price: string;
}

/** Month ticks under the line, like a chart's x-axis, with the close on that day. */
export function drawDateMarkers(scene: Phaser.Scene, markers: DateMarker[], color: number): void {
  const ticks = scene.add.graphics().setDepth(2);
  ticks.lineStyle(2, color, 0.45);
  const hex = `#${color.toString(16).padStart(6, "0")}`;

  for (const m of markers) {
    ticks.lineBetween(m.x, m.groundY + 8, m.x, m.groundY + 30);
    scene.add
      .text(m.x, m.groundY + 36, m.label, {
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
        fontSize: "20px",
        color: hex,
      })
      .setOrigin(0.5, 0)
      .setAlpha(0.75)
      .setDepth(2);
    scene.add
      .text(m.x, m.groundY + 60, m.price, {
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
        fontSize: "18px",
        color: "#c8ccd8",
      })
      .setOrigin(0.5, 0)
      .setAlpha(0.5)
      .setDepth(2);
  }
}

/** Deterministic 0..1 noise, so the skyline is the same every ride. */
function rand(seed: number): number {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Two layers of city skyline behind the terrain, scrolling slower than the
 * world for depth. Vertically they barely move, so they stay a backdrop at the
 * bottom of the screen however high or low the chart goes.
 */
export function drawSkyline(scene: Phaser.Scene, worldWidth: number, viewWidth: number, viewHeight: number): void {
  const layers = [
    { factor: 0.12, color: 0x141826, minH: 260, maxH: 620, depth: -20, seed: 1 },
    { factor: 0.25, color: 0x191e2e, minH: 160, maxH: 460, depth: -10, seed: 7 },
  ];

  for (const layer of layers) {
    const g = scene.add.graphics().setScrollFactor(layer.factor, 0.04).setDepth(layer.depth);
    const span = worldWidth * layer.factor + viewWidth * 1.5;
    const baseY = viewHeight + 40;
    let x = -200;
    let i = 0;
    while (x < span) {
      const w = 90 + rand(layer.seed * 1000 + i) * 170;
      const h = layer.minH + rand(layer.seed * 2000 + i) * (layer.maxH - layer.minH);
      g.fillStyle(layer.color, 1);
      g.fillRect(x, baseY - h, w, h);

      // A few lit windows so it reads as a city rather than bar chart.
      g.fillStyle(0x2a3048, 1);
      for (let wy = baseY - h + 24; wy < baseY - 30; wy += 38) {
        for (let wx = x + 14; wx < x + w - 14; wx += 26) {
          if (rand(wx * 3.1 + wy * 7.7 + layer.seed) > 0.72) g.fillRect(wx, wy, 8, 12);
        }
      }
      x += w + 6 + rand(layer.seed * 3000 + i) * 30;
      i++;
    }
  }
}

/** Start and finish flags planted on the line. */
export function drawFlag(scene: Phaser.Scene, x: number, groundY: number, label: string, color: number): void {
  const g = scene.add.graphics().setDepth(2);
  g.lineStyle(4, 0xe8e8e8, 1);
  g.lineBetween(x, groundY, x, groundY - 150);

  if (label === "FINISH") {
    // Checkered.
    const size = 14;
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 6; c++) {
        g.fillStyle((r + c) % 2 === 0 ? 0xffffff : 0x111111, 1);
        g.fillRect(x + c * size, groundY - 150 + r * size, size, size);
      }
    }
    return;
  }

  g.fillStyle(color, 1);
  g.fillRoundedRect(x + 2, groundY - 150, 110, 40, 6);
  scene.add
    .text(x + 57, groundY - 130, label, {
      fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
      fontSize: "22px",
      fontStyle: "bold",
      color: "#0d0f16",
    })
    .setOrigin(0.5)
    .setDepth(3);
}
