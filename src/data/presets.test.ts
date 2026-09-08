import { describe, expect, it } from "vitest";
import { TUNING } from "../config/tuning";
import { PRESETS, resolveTerrainParams } from "./presets";

describe("PRESETS", () => {
  it("has exactly five presets with unique ids", () => {
    expect(PRESETS).toHaveLength(5);
    expect(new Set(PRESETS.map((p) => p.id)).size).toBe(5);
  });

  it("every preset references an existing data file path under /data", () => {
    PRESETS.forEach((p) => {
      expect(p.dataFile).toMatch(/^\/data\/.+\.json$/);
    });
  });
});

describe("resolveTerrainParams", () => {
  it("falls back to the recommended difficulty's base params with no overrides", () => {
    const preset = PRESETS.find((p) => p.id === "dotcom-bubble")!;
    const resolved = resolveTerrainParams(preset);
    const base = TUNING.TERRAIN[preset.recommendedDifficulty];

    expect(resolved.SMOOTH_WINDOW).toBe(base.SMOOTH_WINDOW);
    expect(resolved.VOLATILITY_FACTOR).toBe(base.VOLATILITY_FACTOR);
    expect(resolved.MAX_SLOPE_DEG).toBe(preset.terrainOverrides?.MAX_SLOPE_DEG);
  });

  it("only overrides the specific fields a preset provides", () => {
    const preset = PRESETS.find((p) => p.id === "1929-crash")!;
    const resolved = resolveTerrainParams(preset);
    const base = TUNING.TERRAIN[preset.recommendedDifficulty];

    expect(resolved.SMOOTH_WINDOW).toBe(15);
    expect(resolved.VOLATILITY_FACTOR).toBe(1.2);
    // Not overridden - should pass through from the base difficulty preset.
    expect(resolved.MAX_SLOPE_DEG).toBe(base.MAX_SLOPE_DEG);
    expect(resolved.TEXTURE_FREQ).toBe(base.TEXTURE_FREQ);
    expect(resolved.TEXTURE_AMP).toBe(base.TEXTURE_AMP);
  });

  it("gives GameStop a much higher volatility factor than its VOLATILE base", () => {
    const preset = PRESETS.find((p) => p.id === "gamestop-squeeze-2021")!;
    const resolved = resolveTerrainParams(preset);
    expect(resolved.VOLATILITY_FACTOR).toBeGreaterThan(TUNING.TERRAIN.VOLATILE.VOLATILITY_FACTOR);
  });

  it("uses an explicit difficulty override instead of the preset's recommended one", () => {
    const preset = PRESETS.find((p) => p.id === "dotcom-bubble")!;
    const resolved = resolveTerrainParams(preset, "CHILL");
    expect(resolved.SMOOTH_WINDOW).toBe(TUNING.TERRAIN.CHILL.SMOOTH_WINDOW);
    expect(resolved.VOLATILITY_FACTOR).toBe(TUNING.TERRAIN.CHILL.VOLATILITY_FACTOR);
    // The preset's own override still wins over the swapped-in base difficulty.
    expect(resolved.MAX_SLOPE_DEG).toBe(preset.terrainOverrides?.MAX_SLOPE_DEG);
  });
});
