import { describe, expect, it } from "vitest";
import {
  addTexture,
  amplifyVolatility,
  capGradient,
  normalize,
  smooth,
  toWorldSpace,
  TerrainGenerator,
} from "./TerrainGenerator";

describe("normalize", () => {
  it("maps prices to [0, 1] using min-max", () => {
    expect(normalize([10, 20, 30])).toEqual([0, 0.5, 1]);
  });

  it("returns 0.5 for every point when all prices are equal", () => {
    expect(normalize([5, 5, 5])).toEqual([0.5, 0.5, 0.5]);
  });

  it("returns an empty array for empty input", () => {
    expect(normalize([])).toEqual([]);
  });
});

describe("smooth", () => {
  it("is a no-op for a window size of 1 or less", () => {
    expect(smooth([1, 5, 2, 8], 1)).toEqual([1, 5, 2, 8]);
    expect(smooth([1, 5, 2, 8], 0)).toEqual([1, 5, 2, 8]);
  });

  it("averages a centered window, clamping at the array edges", () => {
    const result = smooth([0, 0, 9, 0, 0], 3);
    expect(result[0]).toBeCloseTo(0); // edge: only [0,0] average
    expect(result[2]).toBeCloseTo(3); // (0 + 9 + 0) / 3
  });

  it("flattens noise more as the window grows", () => {
    const noisy = [0, 10, 0, 10, 0, 10, 0, 10];
    const light = smooth(noisy, 3);
    const heavy = smooth(noisy, 7);
    const variance = (arr: number[]) => {
      const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
      return arr.reduce((a, b) => a + (b - mean) ** 2, 0) / arr.length;
    };
    expect(variance(heavy)).toBeLessThan(variance(light));
  });
});

describe("amplifyVolatility", () => {
  it("leaves the series unchanged at factor 1 (identity)", () => {
    const values = normalize([1, 3, 2, 5, 4]);
    const result = amplifyVolatility(values, 1);
    values.forEach((v, i) => expect(result[i]).toBeCloseTo(v, 5));
  });

  it("exaggerates a big move more than small moves as factor grows", () => {
    // One dramatic jump surrounded by tiny wiggles.
    const values = normalize([0, 1, 2, 1, 50, 49, 50]);
    const mild = amplifyVolatility(values, 1.2);
    const strong = amplifyVolatility(values, 4);

    // The dramatic jump's index in the normalized series.
    const jumpIndex = 4;
    const mildJump = Math.abs(mild[jumpIndex] - mild[jumpIndex - 1]);
    const strongJump = Math.abs(strong[jumpIndex] - strong[jumpIndex - 1]);
    expect(strongJump).toBeGreaterThan(mildJump);
  });

  it("keeps output within [0, 1]", () => {
    const values = normalize([5, 1, 9, 2, 8, 3, 7]);
    const result = amplifyVolatility(values, 5);
    result.forEach((v) => {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    });
  });
});

describe("capGradient", () => {
  it("leaves a shallow ramp unchanged in slope direction", () => {
    const values = [0, 0.05, 0.1, 0.15, 0.2];
    const result = capGradient(values, 80, 400, 400, 1);
    expect(result[result.length - 1]).toBeGreaterThan(result[0]);
  });

  it("clamps a cliff so no consecutive step exceeds the max slope", () => {
    const values = [0, 0, 0, 1, 1, 1]; // a near-vertical cliff in the middle
    const worldWidth = 500;
    const worldHeight = 500;
    const maxSlopeDeg = 20;
    const result = capGradient(values, maxSlopeDeg, worldWidth, worldHeight, 1);

    const dx = worldWidth / (values.length - 1);
    const maxSlope = Math.tan((maxSlopeDeg * Math.PI) / 180);
    const maxDelta = (maxSlope * dx) / worldHeight;

    for (let i = 1; i < result.length; i++) {
      expect(Math.abs(result[i] - result[i - 1])).toBeLessThanOrEqual(maxDelta + 1e-9);
    }
  });
});

describe("addTexture", () => {
  it("is a no-op at zero amplitude", () => {
    const values = [0.2, 0.4, 0.6];
    expect(addTexture(values, 0.5, 0)).toEqual(values);
  });

  it("perturbs flat data so it is no longer perfectly flat", () => {
    const flat = new Array(20).fill(0.5);
    const textured = addTexture(flat, 0.4, 0.02);
    const allSame = textured.every((v) => v === textured[0]);
    expect(allSame).toBe(false);
  });

  it("is deterministic for the same inputs", () => {
    const values = [0.1, 0.2, 0.3, 0.4];
    expect(addTexture(values, 0.3, 0.05)).toEqual(addTexture(values, 0.3, 0.05));
  });
});

describe("toWorldSpace", () => {
  it("maps the highest normalized value to the top of the world (smallest y)", () => {
    const points = toWorldSpace([0, 1, 0], 200, 100);
    expect(points[1].y).toBeLessThan(points[0].y);
    expect(points[1].y).toBeLessThan(points[2].y);
  });

  it("spans the full world width from x=0 to x=worldWidth", () => {
    const points = toWorldSpace([0, 0.5, 1], 300, 100);
    expect(points[0].x).toBe(0);
    expect(points[points.length - 1].x).toBe(300);
  });

  it("clamps out-of-range values into the world height", () => {
    const points = toWorldSpace([-0.2, 1.2], 100, 100);
    expect(points[0].y).toBeLessThanOrEqual(100);
    expect(points[0].y).toBeGreaterThanOrEqual(0);
    expect(points[1].y).toBeLessThanOrEqual(100);
    expect(points[1].y).toBeGreaterThanOrEqual(0);
  });
});

describe("TerrainGenerator.generate", () => {
  const preset = {
    SMOOTH_WINDOW: 3,
    VOLATILITY_FACTOR: 2,
    MAX_SLOPE_DEG: 40,
    TEXTURE_FREQ: 0.3,
    TEXTURE_AMP: 0.02,
  };

  it("produces one terrain point per input price, spanning the requested world size", () => {
    const prices = [10, 12, 11, 15, 20, 18, 25, 22, 30];
    const generator = new TerrainGenerator();
    const points = generator.generate(prices, preset, 1000, 500);

    expect(points).toHaveLength(prices.length);
    expect(points[0].x).toBe(0);
    expect(points[points.length - 1].x).toBe(1000);
    points.forEach((p) => {
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(500);
    });
  });

  it("keeps a flat, boring series rideable (still varies slightly, not literally flat)", () => {
    const prices = new Array(30).fill(100).map((p, i) => p + (i % 2 === 0 ? 0.1 : -0.1));
    const generator = new TerrainGenerator();
    const points = generator.generate(prices, preset, 1000, 500);
    const allSameY = points.every((p) => p.y === points[0].y);
    expect(allSameY).toBe(false);
  });
});
