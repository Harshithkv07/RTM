/**
 * Extracts a price curve from a photo/screenshot of a stock chart.
 *
 * Deliberately dependency-free (no OpenCV.js, which prompt 6A suggested) — see
 * the "Phase 6 notes" section of CLAUDE.md for the reasoning. Everything here
 * is plain array math over RGBA pixels, so every stage is unit-testable in
 * vitest without a DOM or a 10MB async wasm download.
 */

export interface RgbaImage {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Mask {
  width: number;
  height: number;
  data: Uint8Array;
}

export type LineColorSpec =
  | {
      kind: "hue";
      hueCenterDeg: number;
      hueToleranceDeg: number;
      minSaturation: number;
      minValue: number;
    }
  | { kind: "luminance"; mode: "dark" | "light"; threshold: number };

export interface Diagnostics {
  detectedColor: string;
  gapCount: number;
  coveragePct: number;
}

export interface PricePoint {
  t: number;
  price: number;
}

export interface ExtractionResult {
  points: PricePoint[];
  confidence: number;
  diagnostics: Diagnostics;
  /** y (in cropped-image pixels) per column, null where nothing was detected. Used to draw the preview overlay. */
  curve: (number | null)[];
  /** Dimensions of the (possibly downscaled) image the curve is expressed in. */
  width: number;
  height: number;
}

export const EXTRACTION_DEFAULTS = {
  MAX_PROCESS_WIDTH: 900,
  CHROMATIC_MIN_SATURATION: 0.35,
  CHROMATIC_MIN_VALUE: 0.25,
  /** A chart line is thin: even 0.1% of pixels is a real signal. */
  MIN_CHROMATIC_FRACTION: 0.001,
  HUE_TOLERANCE_DEG: 18,
  MASK_MIN_SATURATION: 0.25,
  MASK_MIN_VALUE: 0.18,
  /** A column run taller than this fraction of the image is an area fill, not a stroke. */
  FILL_RUN_RATIO: 0.25,
  MAX_GAP_WIDTH: 24,
  SMOOTH_WINDOW: 5,
  /** A single-column jump bigger than this fraction of height reads as a detection error. */
  JUMP_RATIO: 0.15,
} as const;

// ---------------------------------------------------------------- colour utils

export function rgbToHsv(r: number, g: number, b: number): { h: number; s: number; v: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;

  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;

  let h = 0;
  if (delta !== 0) {
    if (max === rn) h = 60 * (((gn - bn) / delta) % 6);
    else if (max === gn) h = 60 * ((bn - rn) / delta + 2);
    else h = 60 * ((rn - gn) / delta + 4);
  }
  if (h < 0) h += 360;

  return { h, s: max === 0 ? 0 : delta / max, v: max };
}

function hueDistanceDeg(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

function luminance(r: number, g: number, b: number): number {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

// ------------------------------------------------------------------ stage 1-2

export function cropImage(image: RgbaImage, rect: CropRect): RgbaImage {
  const x0 = Math.max(0, Math.min(image.width, Math.round(rect.x)));
  const y0 = Math.max(0, Math.min(image.height, Math.round(rect.y)));
  const x1 = Math.max(x0, Math.min(image.width, Math.round(rect.x + rect.width)));
  const y1 = Math.max(y0, Math.min(image.height, Math.round(rect.y + rect.height)));

  const width = Math.max(1, x1 - x0);
  const height = Math.max(1, y1 - y0);
  const out = new Uint8ClampedArray(width * height * 4);

  for (let y = 0; y < height; y++) {
    const srcStart = ((y + y0) * image.width + x0) * 4;
    out.set(image.data.subarray(srcStart, srcStart + width * 4), y * width * 4);
  }

  return { width, height, data: out };
}

/** Box-samples down to `maxWidth` so a 12MP phone photo doesn't cost a second of JS. */
export function downscale(image: RgbaImage, maxWidth: number): RgbaImage {
  if (image.width <= maxWidth) return image;

  const scale = maxWidth / image.width;
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const out = new Uint8ClampedArray(width * height * 4);

  const boxW = image.width / width;
  const boxH = image.height / height;

  for (let y = 0; y < height; y++) {
    const sy0 = Math.floor(y * boxH);
    const sy1 = Math.max(sy0 + 1, Math.floor((y + 1) * boxH));
    for (let x = 0; x < width; x++) {
      const sx0 = Math.floor(x * boxW);
      const sx1 = Math.max(sx0 + 1, Math.floor((x + 1) * boxW));

      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let sy = sy0; sy < sy1 && sy < image.height; sy++) {
        for (let sx = sx0; sx < sx1 && sx < image.width; sx++) {
          const i = (sy * image.width + sx) * 4;
          r += image.data[i];
          g += image.data[i + 1];
          b += image.data[i + 2];
          n++;
        }
      }

      const o = (y * width + x) * 4;
      out[o] = r / n;
      out[o + 1] = g / n;
      out[o + 2] = b / n;
      out[o + 3] = 255;
    }
  }

  return { width, height, data: out };
}

const HUE_BIN_COUNT = 36;

export function detectLineColor(image: RgbaImage): LineColorSpec {
  const d = EXTRACTION_DEFAULTS;
  const bins = new Float64Array(HUE_BIN_COUNT);
  const binHueSum = new Float64Array(HUE_BIN_COUNT);
  let chromatic = 0;

  const luminances: number[] = [];

  for (let i = 0; i < image.data.length; i += 4) {
    const r = image.data[i];
    const g = image.data[i + 1];
    const b = image.data[i + 2];

    luminances.push(luminance(r, g, b));

    const { h, s, v } = rgbToHsv(r, g, b);
    // Near-white and near-gray are excluded by saturation alone; near-black by value.
    // Deliberately NO upper bound on value — a fully bright line like #00FF00 or
    // #40DCFF has v = 1.0, and an upper cutoff here silently pushed those into the
    // monochrome fallback (caught by the cyan fixture reporting "light line").
    if (s < d.CHROMATIC_MIN_SATURATION) continue;
    if (v < d.CHROMATIC_MIN_VALUE) continue;

    const bin = Math.min(HUE_BIN_COUNT - 1, Math.floor((h / 360) * HUE_BIN_COUNT));
    bins[bin] += 1;
    binHueSum[bin] += h;
    chromatic++;
  }

  const totalPixels = image.width * image.height;
  if (chromatic / totalPixels >= d.MIN_CHROMATIC_FRACTION) {
    let best = 0;
    for (let i = 1; i < HUE_BIN_COUNT; i++) {
      if (bins[i] > bins[best]) best = i;
    }
    const hueCenterDeg = bins[best] > 0 ? binHueSum[best] / bins[best] : (best + 0.5) * (360 / HUE_BIN_COUNT);

    return {
      kind: "hue",
      hueCenterDeg,
      hueToleranceDeg: d.HUE_TOLERANCE_DEG,
      minSaturation: d.MASK_MIN_SATURATION,
      minValue: d.MASK_MIN_VALUE,
    };
  }

  // No chromatic line — fall back to luminance (black line on paper, white line
  // on a dark terminal). Prompt 6A only described the chromatic case, but plenty
  // of real charts are monochrome.
  luminances.sort((a, b) => a - b);
  const median = luminances[Math.floor(luminances.length / 2)];
  return median > 0.5
    ? { kind: "luminance", mode: "dark", threshold: median * 0.6 }
    : { kind: "luminance", mode: "light", threshold: median + (1 - median) * 0.5 };
}

export function describeLineColor(spec: LineColorSpec): string {
  if (spec.kind === "luminance") return spec.mode === "dark" ? "dark line" : "light line";
  const h = spec.hueCenterDeg;
  if (h < 20 || h >= 330) return "red";
  if (h < 45) return "orange";
  if (h < 70) return "yellow";
  if (h < 165) return "green";
  if (h < 200) return "cyan";
  if (h < 260) return "blue";
  if (h < 290) return "purple";
  return "magenta";
}

// -------------------------------------------------------------------- stage 3

export function maskLine(image: RgbaImage, spec: LineColorSpec): Mask {
  const data = new Uint8Array(image.width * image.height);

  for (let p = 0; p < data.length; p++) {
    const i = p * 4;
    const r = image.data[i];
    const g = image.data[i + 1];
    const b = image.data[i + 2];

    if (spec.kind === "hue") {
      const { h, s, v } = rgbToHsv(r, g, b);
      if (s >= spec.minSaturation && v >= spec.minValue && hueDistanceDeg(h, spec.hueCenterDeg) <= spec.hueToleranceDeg) {
        data[p] = 1;
      }
    } else {
      const l = luminance(r, g, b);
      if (spec.mode === "dark" ? l <= spec.threshold : l >= spec.threshold) data[p] = 1;
    }
  }

  return { width: image.width, height: image.height, data };
}

// -------------------------------------------------------------------- stage 4

interface Run {
  start: number;
  end: number;
}

export function columnRuns(mask: Mask, x: number): Run[] {
  const runs: Run[] = [];
  let start = -1;

  for (let y = 0; y < mask.height; y++) {
    const on = mask.data[y * mask.width + x] === 1;
    if (on && start === -1) start = y;
    if (!on && start !== -1) {
      runs.push({ start, end: y - 1 });
      start = -1;
    }
  }
  if (start !== -1) runs.push({ start, end: mask.height - 1 });

  return runs;
}

/**
 * One y per column. Where the mask is a thin stroke this takes the run's centre;
 * where it's a tall run (an area-filled chart, which Groww/Yahoo style charts
 * use constantly) it takes the run's TOP edge, because that edge is the price
 * line and the centre would be halfway down the shading.
 */
export function extractCurve(mask: Mask, fillRunRatio: number = EXTRACTION_DEFAULTS.FILL_RUN_RATIO): (number | null)[] {
  const curve: (number | null)[] = new Array(mask.width).fill(null);

  for (let x = 0; x < mask.width; x++) {
    const runs = columnRuns(mask, x);
    if (runs.length === 0) continue;

    let longest = runs[0];
    for (const run of runs) {
      if (run.end - run.start > longest.end - longest.start) longest = run;
    }

    const runHeight = longest.end - longest.start + 1;
    curve[x] = runHeight / mask.height > fillRunRatio ? longest.start : (longest.start + longest.end) / 2;
  }

  return curve;
}

// -------------------------------------------------------------------- stage 5

export function fillGaps(
  curve: (number | null)[],
  maxGapWidth: number = EXTRACTION_DEFAULTS.MAX_GAP_WIDTH
): (number | null)[] {
  const out = curve.slice();

  let x = 0;
  while (x < out.length) {
    if (out[x] !== null) {
      x++;
      continue;
    }

    const gapStart = x;
    while (x < out.length && out[x] === null) x++;
    const gapEnd = x - 1;

    const before = gapStart - 1;
    const after = x;
    const width = gapEnd - gapStart + 1;

    if (width <= maxGapWidth && before >= 0 && after < out.length) {
      const y0 = out[before] as number;
      const y1 = out[after] as number;
      for (let i = gapStart; i <= gapEnd; i++) {
        out[i] = y0 + ((y1 - y0) * (i - before)) / (after - before);
      }
    }
  }

  return out;
}

// -------------------------------------------------------------------- stage 6

export function smoothCurve(
  curve: (number | null)[],
  window: number = EXTRACTION_DEFAULTS.SMOOTH_WINDOW
): (number | null)[] {
  if (window <= 1) return curve.slice();
  const half = Math.floor(window / 2);

  return curve.map((v, i) => {
    if (v === null) return null;
    let sum = 0;
    let n = 0;
    for (let j = Math.max(0, i - half); j <= Math.min(curve.length - 1, i + half); j++) {
      const s = curve[j];
      if (s !== null) {
        sum += s;
        n++;
      }
    }
    return n > 0 ? sum / n : v;
  });
}

// -------------------------------------------------------------------- stage 7

export function countGaps(curve: (number | null)[]): number {
  let gaps = 0;
  let inGap = false;
  for (const v of curve) {
    if (v === null && !inGap) {
      gaps++;
      inGap = true;
    } else if (v !== null) {
      inGap = false;
    }
  }
  return gaps;
}

export function computeConfidence(curve: (number | null)[], height: number): number {
  if (curve.length === 0) return 0;

  const defined = curve.filter((v): v is number => v !== null);
  const coverage = defined.length / curve.length;
  if (defined.length < 2) return 0;

  let jumps = 0;
  let deltas = 0;
  for (let i = 1; i < curve.length; i++) {
    const a = curve[i - 1];
    const b = curve[i];
    if (a === null || b === null) continue;
    deltas++;
    if (Math.abs(b - a) > height * EXTRACTION_DEFAULTS.JUMP_RATIO) jumps++;
  }
  const continuity = deltas > 0 ? 1 - jumps / deltas : 0;

  const gapCount = countGaps(curve);
  const gapScore = Math.max(0, 1 - gapCount / 20);

  const confidence = 0.5 * coverage + 0.3 * continuity + 0.2 * gapScore;
  return Math.max(0, Math.min(1, confidence));
}

export type ConfidenceBand = "good" | "ok" | "poor";

export function confidenceBand(confidence: number): ConfidenceBand {
  if (confidence > 0.7) return "good";
  if (confidence >= 0.4) return "ok";
  return "poor";
}

export function confidenceMessage(band: ConfidenceBand): string {
  if (band === "good") return "Looks good";
  if (band === "ok") return "Might be off — check the preview";
  return "Couldn't detect clearly — try a manual trace";
}

// ---------------------------------------------------------------- orchestrator

/** Column index as `t`, inverted y as `price` (top of image = high price). */
export function toPricePoints(curve: (number | null)[], height: number): PricePoint[] {
  const points: PricePoint[] = [];
  curve.forEach((y, t) => {
    if (y !== null) points.push({ t, price: height - y });
  });
  return points;
}

export class ChartExtractor {
  async extract(image: RgbaImage, rect?: CropRect): Promise<ExtractionResult> {
    const cropped = rect ? cropImage(image, rect) : image;
    const scaled = downscale(cropped, EXTRACTION_DEFAULTS.MAX_PROCESS_WIDTH);

    const colorSpec = detectLineColor(scaled);
    const mask = maskLine(scaled, colorSpec);

    const raw = extractCurve(mask);
    const filled = fillGaps(raw);
    const curve = smoothCurve(filled);

    const confidence = computeConfidence(curve, scaled.height);
    const defined = curve.filter((v) => v !== null).length;

    return {
      points: toPricePoints(curve, scaled.height),
      confidence,
      diagnostics: {
        detectedColor: describeLineColor(colorSpec),
        gapCount: countGaps(curve),
        coveragePct: curve.length > 0 ? (defined / curve.length) * 100 : 0,
      },
      curve,
      width: scaled.width,
      height: scaled.height,
    };
  }
}
