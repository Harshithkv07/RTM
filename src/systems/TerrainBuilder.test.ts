import { describe, expect, it } from "vitest";
import { computeSpawn, type SpawnGeometry } from "./TerrainBuilder";
import type { TrackPoint } from "../config/testTrack";

const GEOMETRY: SpawnGeometry = {
  wheelbase: 150,
  wheelRadius: 34,
  startMargin: 40,
  clearance: 80,
};

/** Terrain sampled every 8px, height given by a function of x. */
function terrain(heightAt: (x: number) => number, width = 6000): TrackPoint[] {
  const points: TrackPoint[] = [];
  for (let x = 0; x <= width; x += 8) points.push({ x, y: heightAt(x) });
  return points;
}

describe("computeSpawn", () => {
  it("leaves a full wheelbase of margin so the rear wheel is not past the terrain edge", () => {
    const spawn = computeSpawn(terrain(() => 500), GEOMETRY);

    expect(spawn.x).toBe(190); // 0 + 150 + 40
    const rearWheelX = spawn.x - GEOMETRY.wheelbase / 2;
    expect(rearWheelX).toBeGreaterThan(0);
  });

  it("spawns the requested clearance above flat ground", () => {
    const spawn = computeSpawn(terrain(() => 500), GEOMETRY);
    expect(spawn.y).toBe(420); // 500 - 80
  });

  it("clears the HIGHEST ground under the bike, not the terrain's first point", () => {
    // Regression: terrain that climbs steeply from x=0 used to spawn the bike
    // underground, because y came from points[0] while x sat 190px further along.
    // Rises 103px over the first 190px, then keeps climbing — same shape as the
    // imported chart that surfaced this.
    const steep = terrain((x) => Math.max(206, 309 - x * 0.54));
    const spawn = computeSpawn(steep, GEOMETRY);

    const from = spawn.x - GEOMETRY.wheelbase / 2 - GEOMETRY.wheelRadius;
    const to = spawn.x + GEOMETRY.wheelbase / 2 + GEOMETRY.wheelRadius;
    const highestUnderBike = Math.min(...steep.filter((p) => p.x >= from && p.x <= to).map((p) => p.y));

    expect(spawn.y).toBe(highestUnderBike - GEOMETRY.clearance);
    // The whole point: strictly above every bit of ground the bike spans.
    expect(spawn.y).toBeLessThan(highestUnderBike);
    // And well above what the old points[0]-based formula would have produced.
    expect(spawn.y).toBeLessThan(steep[0].y - GEOMETRY.clearance);
  });

  it("ignores terrain outside the bike's own footprint", () => {
    // A spike far down the track must not lift the spawn point.
    const withDistantSpike = terrain((x) => (x > 3000 && x < 3100 ? 10 : 500));
    const spawn = computeSpawn(withDistantSpike, GEOMETRY);
    expect(spawn.y).toBe(420);
  });

  it("handles a single-point series without blowing up", () => {
    const spawn = computeSpawn([{ x: 0, y: 300 }], GEOMETRY);
    expect(spawn.x).toBe(190);
    expect(spawn.y).toBe(220);
  });
});
