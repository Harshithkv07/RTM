export interface TerrainPoint {
  x: number;
  y: number;
}

/**
 * Terrain is the chart itself — real daily closes, no synthetic texture — split
 * into two scales that are treated differently:
 *
 * - the TREND (a few days' moving average) is the shape people recognise: the
 *   1987 cliff, the 2021 squeeze. It is kept at full height.
 * - the CHOP (each day's wiggle around the trend) is real, and kept, but scaled
 *   down. At full size every trading day is a 30°+ step for 1 in 10 days, and
 *   this bike — tuned on gentle ground — spends the ride bouncing and rolling
 *   back off them (measured: ~40px/s against ~190px/s on the old terrain).
 */
export interface TerrainParams {
  /**
   * Smoothing span in WORLD PIXELS, converted to a window over daily closes. A
   * one-year map spaces days ~95px apart and is left raw; a three-year map packs
   * them at ~32px, where raw closes are sawtooth a wheel can't track, so it gets
   * a 3-5 day window. Same physical result either way.
   */
  SMOOTH_PX: number;
  /** Span, in world pixels, of the moving average that defines the trend. */
  TREND_PX: number;
  /** How much of the day-to-day chop around the trend survives (0 = trend only, 1 = raw). */
  CHOP_GAIN: number;
  /**
   * The vertical scale is fitted per chart so a TYPICAL day is this steep. That
   * is what makes the pack fair and the difficulty honest: ordinary days feel the
   * same on every map, and what separates GameStop from the 2008 grind is how
   * far its big days stick out above that baseline.
   */
  TARGET_MEDIAN_SLOPE_DEG: number;
  /** Floor for the fitted height, so a choppy chart still has a visible shape. */
  MIN_HEIGHT: number;
  /** Ceiling for the fitted height — beyond this, crests launch the bike off-screen. */
  MAX_HEIGHT: number;
  /** Steepest any DESCENT may be. Crash days get spread over a few extra points. */
  MAX_SLOPE_DEG: number;
  /**
   * Steepest any CLIMB may be — lower than descents on purpose. A steep drop is
   * the fun part; a steep climb the bike can't get up is a trap. GameStop's
   * squeeze ($17 to $347 in two weeks) was one unbroken 50° wall a thousand
   * pixels tall until climbs were capped: now it's a long ramp that tops out a
   * few days late, followed by the collapse at full steepness.
   */
  MAX_CLIMB_DEG: number;
  /**
   * Span, in world pixels, over which every corner is rounded after the slope
   * cap. Each day's close is a kink in the line, and at riding speed a convex
   * kink is a ramp: too little rounding and the bike launches off every crest.
   */
  CORNER_EASE_PX: number;
}

export interface GeneratedTerrain {
  points: TerrainPoint[];
  /** World height the chart was fitted to. Terrain spans y = 0 (the high) to y = height (the low). */
  height: number;
}

/**
 * Terrain point spacing in world pixels. Fixed so a 250-day year and a 1000-day
 * era produce the same physical resolution. Resampling is linear, so it keeps the
 * chart's corners exactly where the days are — it adds points, not shape.
 * Kept comfortably under the bike's wheel diameter so wheels roll rather than
 * catch on segment corners.
 */
export const TARGET_POINT_SPACING_PX = 18;

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function normalize(prices: number[]): number[] {
  if (prices.length === 0) return [];
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = max - min;
  if (range === 0) return prices.map(() => 0.5);
  return prices.map((p) => (p - min) / range);
}

/** Linear resample to a fixed point count, so terrain density is set by the world, not the dataset. */
export function resample(values: number[], targetCount: number): number[] {
  if (values.length === 0 || targetCount <= 0) return [];
  if (values.length === 1) return new Array(targetCount).fill(values[0]);
  if (targetCount === 1) return [values[0]];
  if (targetCount === values.length) return values.slice();

  const last = values.length - 1;
  const out: number[] = [];
  for (let i = 0; i < targetCount; i++) {
    const t = (i / (targetCount - 1)) * last;
    const i0 = Math.floor(t);
    const i1 = Math.min(last, i0 + 1);
    out.push(values[i0] + (values[i1] - values[i0]) * (t - i0));
  }
  return out;
}

export function smooth(values: number[], windowSize: number): number[] {
  if (windowSize <= 1) return values.slice();
  const half = Math.floor(windowSize / 2);
  return values.map((_, i) => {
    const start = Math.max(0, i - half);
    const end = Math.min(values.length - 1, i + half);
    let sum = 0;
    for (let j = start; j <= end; j++) sum += values[j];
    return sum / (end - start + 1);
  });
}

/** Odd smoothing window over `count` evenly spread closes that spans roughly `spanPx` of world. */
export function smoothWindowFor(spanPx: number, count: number, worldWidth: number): number {
  if (count < 2) return 1;
  const dayDx = worldWidth / (count - 1);
  const window = Math.max(1, Math.round(spanPx / dayDx));
  return window % 2 === 0 ? window + 1 : window;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) / 2)];
}

/**
 * World height at which the median day-to-day move of `values` (normalized
 * 0..1, spread across `worldWidth`) is `targetSlopeDeg` steep, clamped.
 */
export function fitHeight(
  values: number[],
  worldWidth: number,
  targetSlopeDeg: number,
  minHeight: number,
  maxHeight: number
): number {
  if (values.length < 2) return minHeight;
  const dayDx = worldWidth / (values.length - 1);
  const moves: number[] = [];
  for (let i = 1; i < values.length; i++) moves.push(Math.abs(values[i] - values[i - 1]));
  const typical = median(moves);
  if (typical <= 0) return minHeight;
  const height = (Math.tan(degToRad(targetSlopeDeg)) * dayDx) / typical;
  return Math.min(maxHeight, Math.max(minHeight, height));
}

/**
 * Caps the rise/run between consecutive points, given the real pixel
 * dimensions the series will eventually be scaled to: descents to
 * `maxSlopeDeg`, climbs to `maxClimbDeg` (defaults to the same). Then lightly
 * smooths the clamp boundaries so they blend instead of forming a kink.
 *
 * The two are capped in opposite directions, and that matters:
 *
 * - Descents are capped FORWARD: a crash day that is too steep carries on
 *   falling over the next few points. The drop starts on the right day.
 * - Climbs are capped BACKWARD: a rally that is too steep starts climbing
 *   earlier, so the PEAK still lands on its day at its full height. Capping
 *   climbs forward instead makes the ground lag behind the price, and a short
 *   spike (GameStop: $17 to $347 and back inside a month) never gets anywhere
 *   near its top before the price turns — the map's whole story disappears.
 */
export function capGradient(
  values: number[],
  maxSlopeDeg: number,
  worldWidth: number,
  worldHeight: number,
  easeWindow: number,
  maxClimbDeg: number = maxSlopeDeg
): number[] {
  const n = values.length;
  if (n < 2) return values.slice();

  const dx = worldWidth / (n - 1);
  const maxDrop = (Math.tan(degToRad(maxSlopeDeg)) * dx) / worldHeight;
  const maxRise = (Math.tan(degToRad(maxClimbDeg)) * dx) / worldHeight;

  // Values are prices: rising value = rising ground = a climb for a bike riding right.
  const capped = values.slice();
  for (let i = n - 2; i >= 0; i--) {
    if (capped[i + 1] - capped[i] > maxRise) capped[i] = capped[i + 1] - maxRise;
  }
  for (let i = 1; i < n; i++) {
    if (capped[i - 1] - capped[i] > maxDrop) capped[i] = capped[i - 1] - maxDrop;
  }

  return smooth(capped, easeWindow);
}

export function toWorldSpace(values: number[], worldWidth: number, worldHeight: number): TerrainPoint[] {
  const n = values.length;
  if (n === 0) return [];
  if (n === 1) return [{ x: 0, y: worldHeight - values[0] * worldHeight }];

  return values.map((v, i) => {
    const clamped = Math.min(1, Math.max(0, v));
    const x = (i / (n - 1)) * worldWidth;
    const y = worldHeight - clamped * worldHeight;
    return { x, y };
  });
}

export class TerrainGenerator {
  generate(prices: number[], params: TerrainParams, worldWidth: number): GeneratedTerrain {
    const normalized = normalize(prices);
    // Smooth over DAYS, before resampling: the window is about closes, and
    // smoothing after a linear resample would only round corners.
    const window = smoothWindowFor(params.SMOOTH_PX, normalized.length, worldWidth);
    const smoothed = smooth(normalized, window);
    const trend = smooth(smoothed, smoothWindowFor(params.TREND_PX, normalized.length, worldWidth));
    const daily = normalize(smoothed.map((v, i) => trend[i] + params.CHOP_GAIN * (v - trend[i])));
    const height = fitHeight(
      daily,
      worldWidth,
      params.TARGET_MEDIAN_SLOPE_DEG,
      params.MIN_HEIGHT,
      params.MAX_HEIGHT
    );

    const targetCount = Math.max(2, Math.round(worldWidth / TARGET_POINT_SPACING_PX));
    const resampled = resample(daily, targetCount);
    const easeWindow = smoothWindowFor(params.CORNER_EASE_PX, targetCount, worldWidth);
    const capped = capGradient(resampled, params.MAX_SLOPE_DEG, worldWidth, height, easeWindow, params.MAX_CLIMB_DEG);
    return { points: toWorldSpace(capped, worldWidth, height), height };
  }
}
