import { describe, expect, it } from "vitest";
import { DEFAULT_COIN_LAYOUT, placeCoins } from "./Coins";
import { groundYAt } from "./TerrainQuery";
import type { TerrainPoint } from "./TerrainGenerator";

function line(width: number, spacing: number, y: (x: number) => number): TerrainPoint[] {
  const out: TerrainPoint[] = [];
  for (let x = 0; x <= width; x += spacing) out.push({ x, y: y(x) });
  return out;
}

describe("placeCoins", () => {
  it("lays a steady trail above flat ground, clear of the start and finish", () => {
    const flat = line(6000, 18, () => 500);
    const coins = placeCoins(flat);
    expect(coins.length).toBeGreaterThan(10);
    for (const c of coins) {
      expect(c.air).toBe(false);
      expect(c.y).toBeCloseTo(500 - DEFAULT_COIN_LAYOUT.heightPx);
      expect(c.x).toBeGreaterThanOrEqual(DEFAULT_COIN_LAYOUT.startX);
      expect(c.x).toBeLessThanOrEqual(6000 - DEFAULT_COIN_LAYOUT.endMarginPx);
    }
  });

  it("puts an arc of air coins over a crest that drops away", () => {
    // Climb to a crest at x=3000, then fall away steeply.
    const crest = line(6000, 18, (x) => (x < 3000 ? 800 - x * 0.1 : 500 + (x - 3000) * 0.9));
    const coins = placeCoins(crest);
    const air = coins.filter((c) => c.air);
    expect(air.length).toBeGreaterThan(0);
    for (const c of air) {
      expect(c.x).toBeGreaterThan(3000 - 100);
      expect(c.x).toBeLessThan(3000 + DEFAULT_COIN_LAYOUT.arcLookaheadPx);
    }
  });

  it("never puts a coin inside the ground", () => {
    const hilly = line(12000, 18, (x) => 600 + Math.sin(x / 300) * 200 + Math.sin(x / 71) * 40);
    for (const c of placeCoins(hilly)) {
      expect(c.y).toBeLessThan(groundYAt(hilly, c.x));
    }
  });

  it("returns coins in ride order and is deterministic", () => {
    const hilly = line(8000, 18, (x) => 600 + Math.sin(x / 250) * 220);
    const a = placeCoins(hilly);
    for (let i = 1; i < a.length; i++) expect(a[i].x).toBeGreaterThanOrEqual(a[i - 1].x);
    expect(placeCoins(hilly)).toEqual(a);
  });
});

describe("groundYAt", () => {
  const pts = [
    { x: 0, y: 100 },
    { x: 10, y: 200 },
    { x: 20, y: 100 },
  ];

  it("interpolates between points", () => {
    expect(groundYAt(pts, 5)).toBeCloseTo(150);
    expect(groundYAt(pts, 15)).toBeCloseTo(150);
  });

  it("clamps outside the terrain", () => {
    expect(groundYAt(pts, -50)).toBe(100);
    expect(groundYAt(pts, 500)).toBe(100);
  });
});
