import { describe, expect, it } from "vitest";
import { TUNING } from "../config/tuning";
import { PRESETS, resolveTerrainParams } from "./presets";

describe("PRESETS", () => {
  it("has ten maps with unique ids", () => {
    expect(PRESETS).toHaveLength(10);
    expect(new Set(PRESETS.map((p) => p.id)).size).toBe(10);
  });

  it("gives every map a distinct data file and hero colour", () => {
    expect(new Set(PRESETS.map((p) => p.dataFile)).size).toBe(PRESETS.length);
    expect(new Set(PRESETS.map((p) => p.heroColor)).size).toBe(PRESETS.length);
  });

  it("gives every map the copy the menu and story card need", () => {
    for (const p of PRESETS) {
      expect(p.title.length).toBeGreaterThan(0);
      expect(p.subtitle.length).toBeGreaterThan(0);
      expect(p.ticker.length).toBeGreaterThan(0);
      expect(p.period).toMatch(/\d{4}/);
      // Two or three sentences of story, per the plan — not a stub.
      expect(p.story.length).toBeGreaterThan(80);
    }
  });

  it("spreads maps across all three difficulties so the pack isn't one-note", () => {
    const used = new Set(PRESETS.map((p) => p.recommendedDifficulty));
    expect(used.size).toBe(3);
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
    expect(resolved.TEXTURE_WAVELENGTH_PX).toBe(base.TEXTURE_WAVELENGTH_PX);
    expect(resolved.TEXTURE_AMP_PX).toBe(base.TEXTURE_AMP_PX);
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
