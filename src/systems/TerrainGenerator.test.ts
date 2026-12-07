import { describe, expect, it } from "vitest";
import {
  capGradient,
  fitHeight,
  smoothWindowFor,
  normalize,
  smooth,
  toWorldSpace,
  resample,
  TerrainGenerator,
  TARGET_POINT_SPACING_PX,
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

describe("resample", () => {
  it("stretches a short series to the target count, keeping both endpoints", () => {
    const out = resample([0, 10], 5);
    expect(out).toHaveLength(5);
    expect(out[0]).toBe(0);
    expect(out[4]).toBe(10);
    expect(out[2]).toBeCloseTo(5);
  });

  it("compresses a long series to the target count, keeping both endpoints", () => {
    const input = Array.from({ length: 100 }, (_, i) => i);
    const out = resample(input, 11);
    expect(out).toHaveLength(11);
    expect(out[0]).toBe(0);
    expect(out[10]).toBe(99);
  });

  it("interpolates linearly rather than inventing new extremes", () => {
    const input = [0, 100, 0];
    const out = resample(input, 21);
    expect(Math.max(...out)).toBe(100);
    expect(Math.min(...out)).toBe(0);
  });

  it("handles degenerate inputs", () => {
    expect(resample([], 10)).toEqual([]);
    expect(resample([7], 3)).toEqual([7, 7, 7]);
    expect(resample([1, 2, 3], 1)).toEqual([1]);
    expect(resample([1, 2, 3], 3)).toEqual([1, 2, 3]);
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

describe("capGradient", () => {
  it("caps climbs and descents separately", () => {
    // A sharp step up and a sharp step down, on a 50x100 world with 10px spacing.
    const up = capGradient([0, 0, 1, 1, 1, 1], 60, 50, 100, 1, 20);
    const down = capGradient([1, 1, 0, 0, 0, 0], 60, 50, 100, 1, 20);
    const dx = 10;
    const rise = Math.max(...up.slice(1).map((v, i) => v - up[i])) * 100;
    const drop = Math.max(...down.slice(1).map((v, i) => down[i] - v)) * 100;
    expect(rise).toBeCloseTo(Math.tan((20 * Math.PI) / 180) * dx, 5);
    expect(drop).toBeCloseTo(Math.tan((60 * Math.PI) / 180) * dx, 5);
  });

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

describe("smoothWindowFor", () => {
  it("leaves sparse data (days far apart) unsmoothed", () => {
    // 250 days over 24000px is ~96px a day — a 100px span is one day, i.e. no smoothing.
    expect(smoothWindowFor(100, 250, 24000)).toBe(1);
  });

  it("smooths dense data over more days to cover the same world span", () => {
    // 1000 days over 24000px is 24px a day: 100px is ~4 days, rounded up to odd.
    expect(smoothWindowFor(100, 1000, 24000)).toBe(5);
  });

  it("always returns an odd window so it stays centred", () => {
    for (const count of [50, 300, 700, 1200]) {
      expect(smoothWindowFor(100, count, 24000) % 2).toBe(1);
    }
  });
});

describe("fitHeight", () => {
  it("makes the median day exactly the target slope when unclamped", () => {
    // Alternating 0.01 moves over 100 points spread across 990px: 10px per day.
    const values = Array.from({ length: 100 }, (_, i) => (i % 2) * 0.01);
    const height = fitHeight(values, 990, 45, 1, 1e9);
    // tan(45) * 10px / 0.01 = 1000
    expect(height).toBeCloseTo(1000, 3);
  });

  it("clamps to the floor and ceiling", () => {
    const calm = Array.from({ length: 100 }, (_, i) => (i % 2) * 0.0001);
    const wild = Array.from({ length: 100 }, (_, i) => (i % 2) * 0.9);
    expect(fitHeight(calm, 1000, 12, 800, 2000)).toBe(2000);
    expect(fitHeight(wild, 1000, 12, 800, 2000)).toBe(800);
  });

  it("falls back to the floor for a flat series", () => {
    expect(fitHeight([0.5, 0.5, 0.5], 1000, 12, 900, 2000)).toBe(900);
  });
});

describe("TerrainGenerator.generate", () => {
  const params = {
    SMOOTH_PX: 100,
    TREND_PX: 600,
    CHOP_GAIN: 0.35,
    TARGET_MEDIAN_SLOPE_DEG: 12,
    MIN_HEIGHT: 400,
    MAX_HEIGHT: 2000,
    MAX_SLOPE_DEG: 50,
    MAX_CLIMB_DEG: 35,
    CORNER_EASE_PX: 54,
  };
  const wavy = (n: number) => Array.from({ length: n }, (_, i) => 100 + Math.sin(i / 9) * 20 + (i % 3));

  it("spans the world width and stays inside the fitted height", () => {
    const { points, height } = new TerrainGenerator().generate(wavy(250), params, 6000);
    expect(points[0].x).toBe(0);
    expect(points[points.length - 1].x).toBe(6000);
    expect(height).toBeGreaterThanOrEqual(params.MIN_HEIGHT);
    expect(height).toBeLessThanOrEqual(params.MAX_HEIGHT);
    points.forEach((p) => {
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(height);
    });
  });

  it("sets point density from the world size, not the dataset length", () => {
    const generator = new TerrainGenerator();
    const sparse = generator.generate([10, 30, 20, 40], params, 1800).points;
    const dense = generator.generate(wavy(900), params, 1800).points;
    const expected = Math.round(1800 / TARGET_POINT_SPACING_PX);
    expect(sparse).toHaveLength(expected);
    expect(dense).toHaveLength(expected);
    expect(sparse[1].x - sparse[0].x).toBeCloseTo(TARGET_POINT_SPACING_PX, 0);
  });

  it("keeps the chart's shape: the highest close is the highest ground", () => {
    const prices = [10, 11, 12, 40, 13, 12, 11, 10, 9, 10];
    const { points } = new TerrainGenerator().generate(prices, { ...params, MAX_SLOPE_DEG: 89 }, 2000);
    const top = points.reduce((best, p) => (p.y < best.y ? p : best));
    // Day 3 of 9 sits at x = 3/9 of the world.
    expect(top.x).toBeGreaterThan(2000 * (2 / 9));
    expect(top.x).toBeLessThan(2000 * (4 / 9));
  });

  it("never exceeds the descent or climb caps, however violent the data", () => {
    // A squeeze and a crash: straight up, then straight down.
    const spike = [...Array(40).fill(10), ...Array(40).fill(100), ...Array(40).fill(1)];
    const { points } = new TerrainGenerator().generate(spike, params, 4000);
    let steepestClimb = 0;
    let steepestDrop = 0;
    for (let i = 1; i < points.length; i++) {
      // y is down: a negative dy is a climb.
      const deg = (Math.atan2(points[i - 1].y - points[i].y, points[i].x - points[i - 1].x) * 180) / Math.PI;
      steepestClimb = Math.max(steepestClimb, deg);
      steepestDrop = Math.max(steepestDrop, -deg);
    }
    expect(steepestClimb).toBeLessThanOrEqual(params.MAX_CLIMB_DEG + 0.01);
    expect(steepestDrop).toBeLessThanOrEqual(params.MAX_SLOPE_DEG + 0.01);
    // And the caps actually bind here, so the test is testing something.
    expect(steepestClimb).toBeGreaterThan(params.MAX_CLIMB_DEG - 3);
    expect(steepestDrop).toBeGreaterThan(params.MAX_CLIMB_DEG + 3);
  });

  it("keeps a short spike's peak at full height and on its day, however gentle the climb cap", () => {
    // A GameStop: flat, a three-day spike, flat again.
    const prices = [...Array(60).fill(10), 100, 100, 100, ...Array(60).fill(10)];
    const gentle = { ...params, MAX_CLIMB_DEG: 8, TREND_PX: 1, CHOP_GAIN: 1 };
    const { points, height } = new TerrainGenerator().generate(prices, gentle, 6000);
    const top = points.reduce((best, p) => (p.y < best.y ? p : best));
    // The spike sits at days 60-62 of 122.
    expect(top.x).toBeGreaterThan(6000 * (57 / 122));
    expect(top.x).toBeLessThan(6000 * (65 / 122));
    // Near the very top of the world, not lagging halfway up a ramp.
    expect(top.y).toBeLessThan(height * 0.1);
  });

  it("is deterministic", () => {
    const generator = new TerrainGenerator();
    expect(generator.generate(wavy(300), params, 5000)).toEqual(generator.generate(wavy(300), params, 5000));
  });
});
