import { describe, expect, it } from "vitest";
import { TUNING } from "../config/tuning";
import { TerrainGenerator } from "../systems/TerrainGenerator";
import { rateTerrain } from "../systems/TerrainQuery";
import { PRESETS, resolveTerrainParams } from "./presets";

interface DataFile {
  synthetic: boolean;
  source?: string;
  data: { t: number; price: number }[];
}

// Vite resolves these at build time, so the test reads exactly the files the game ships.
const DATA_FILES = import.meta.glob<DataFile>("../../public/data/*.json", { eager: true, import: "default" });

function loadData(dataFile: string): DataFile {
  const file = DATA_FILES[`../../public${dataFile}`];
  if (!file) throw new Error(`missing data file ${dataFile}`);
  return file;
}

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

  it("every preset references an existing data file path under /data", () => {
    PRESETS.forEach((p) => {
      expect(p.dataFile).toMatch(/^\/data\/.+\.json$/);
    });
  });
});

describe("map data", () => {
  it.each(PRESETS.map((p) => [p.id, p] as const))("%s is real, time-ordered daily closes", (_id, preset) => {
    const file = loadData(preset.dataFile);
    expect(file.synthetic).toBe(false);
    expect(file.source).toMatch(/Yahoo Finance/);
    // A year or more of trading days — these are long maps.
    expect(file.data.length).toBeGreaterThan(240);
    for (let i = 1; i < file.data.length; i++) {
      expect(file.data[i].t).toBeGreaterThan(file.data[i - 1].t);
      expect(file.data[i].price).toBeGreaterThan(0);
    }
  });
});

describe("difficulty labels", () => {
  // The label on the menu has to be the terrain the player actually gets. If a
  // tuning or data change moves a map across a threshold, this is where it shows.
  it.each(PRESETS.map((p) => [p.id, p] as const))("%s is labelled with its measured difficulty", (_id, preset) => {
    const prices = loadData(preset.dataFile).data.map((d) => d.price);
    const params = resolveTerrainParams(preset);
    const { points } = new TerrainGenerator().generate(prices, params, TUNING.WORLD.MAP_WIDTH);
    expect(rateTerrain(points, params.MAX_CLIMB_DEG).difficulty).toBe(preset.difficulty);
  });

  it("spreads the pack across at least three difficulties so it isn't one-note", () => {
    expect(new Set(PRESETS.map((p) => p.difficulty)).size).toBeGreaterThanOrEqual(3);
  });
});

describe("resolveTerrainParams", () => {
  it("is the shared terrain recipe when a map has no overrides", () => {
    const preset = { ...PRESETS[0], terrainOverrides: undefined };
    expect(resolveTerrainParams(preset)).toEqual(TUNING.TERRAIN);
  });

  it("only overrides the specific fields a map provides", () => {
    const preset = { ...PRESETS[0], terrainOverrides: { MAX_SLOPE_DEG: 40 } };
    const resolved = resolveTerrainParams(preset);
    expect(resolved.MAX_SLOPE_DEG).toBe(40);
    expect(resolved.SMOOTH_PX).toBe(TUNING.TERRAIN.SMOOTH_PX);
  });
});
