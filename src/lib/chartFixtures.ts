import type { CropRect, RgbaImage } from "../systems/ChartExtractor";

/**
 * Synthetic stand-ins for the "five real chart screenshots" prompt 6B asks for.
 *
 * Real screenshots of Yahoo/TradingView/Groww/Zerodha aren't something this repo
 * can legitimately ship, but these reproduce the visual traits that actually
 * break extraction — area fills, gridlines, axis furniture, thick strokes,
 * monochrome prints, sensor noise — AND they come with ground truth, so the
 * tests can measure real pixel error instead of eyeballing. Validating against
 * genuine screenshots from those apps is still a manual step (see CLAUDE.md).
 */

export type Rgb = [number, number, number];

export interface ChartStyle {
  id: string;
  label: string;
  hint: string;
  bg: Rgb;
  line: Rgb;
  lineWidth: number;
  grid?: { color: Rgb; spacing: number };
  areaFill?: { color: Rgb; alpha: number };
  /** 0..1 per-channel jitter, simulating camera sensor noise / JPEG mush. */
  noise?: number;
  /** Draws fake axis-label smudges in the margins, like a real screenshot has. */
  axisFurniture?: boolean;
  seed: number;
}

export interface ChartFixture {
  style: ChartStyle;
  image: RgbaImage;
  /** Ground-truth line-centre y per image column; null outside the plot area. */
  truth: (number | null)[];
  /** The region a user would crop to — the plot area, excluding axes. */
  plotRect: CropRect;
}

const IMAGE_WIDTH = 800;
const IMAGE_HEIGHT = 420;
const PLOT_INSET = { left: 56, top: 20, right: 24, bottom: 44 };

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic smoothed random walk in 0..1. */
export function makeSeries(seed: number, length: number): number[] {
  const rng = mulberry32(seed);
  const raw: number[] = [];
  let v = 0.5;
  for (let i = 0; i < length; i++) {
    v += (rng() - 0.5) * 0.08;
    v = Math.max(0.05, Math.min(0.95, v));
    raw.push(v);
  }

  // Smooth so the line is chart-like rather than static-like.
  const window = 9;
  const half = Math.floor(window / 2);
  return raw.map((_, i) => {
    let sum = 0;
    let n = 0;
    for (let j = Math.max(0, i - half); j <= Math.min(raw.length - 1, i + half); j++) {
      sum += raw[j];
      n++;
    }
    return sum / n;
  });
}

function setPx(img: RgbaImage, x: number, y: number, [r, g, b]: Rgb): void {
  if (x < 0 || y < 0 || x >= img.width || y >= img.height) return;
  const i = (y * img.width + x) * 4;
  img.data[i] = r;
  img.data[i + 1] = g;
  img.data[i + 2] = b;
  img.data[i + 3] = 255;
}

function blendPx(img: RgbaImage, x: number, y: number, [r, g, b]: Rgb, alpha: number): void {
  if (x < 0 || y < 0 || x >= img.width || y >= img.height) return;
  const i = (y * img.width + x) * 4;
  img.data[i] = img.data[i] * (1 - alpha) + r * alpha;
  img.data[i + 1] = img.data[i + 1] * (1 - alpha) + g * alpha;
  img.data[i + 2] = img.data[i + 2] * (1 - alpha) + b * alpha;
  img.data[i + 3] = 255;
}

function fillRect(img: RgbaImage, x0: number, y0: number, w: number, h: number, color: Rgb): void {
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0; x < x0 + w; x++) setPx(img, x, y, color);
  }
}

export function renderChartFixture(style: ChartStyle): ChartFixture {
  const image: RgbaImage = {
    width: IMAGE_WIDTH,
    height: IMAGE_HEIGHT,
    data: new Uint8ClampedArray(IMAGE_WIDTH * IMAGE_HEIGHT * 4),
  };

  const plotRect: CropRect = {
    x: PLOT_INSET.left,
    y: PLOT_INSET.top,
    width: IMAGE_WIDTH - PLOT_INSET.left - PLOT_INSET.right,
    height: IMAGE_HEIGHT - PLOT_INSET.top - PLOT_INSET.bottom,
  };

  fillRect(image, 0, 0, IMAGE_WIDTH, IMAGE_HEIGHT, style.bg);

  if (style.grid) {
    for (let x = plotRect.x; x < plotRect.x + plotRect.width; x += style.grid.spacing) {
      for (let y = plotRect.y; y < plotRect.y + plotRect.height; y++) setPx(image, x, y, style.grid.color);
    }
    for (let y = plotRect.y; y < plotRect.y + plotRect.height; y += style.grid.spacing) {
      for (let x = plotRect.x; x < plotRect.x + plotRect.width; x++) setPx(image, x, y, style.grid.color);
    }
  }

  if (style.axisFurniture) {
    const ink: Rgb = style.bg[0] > 128 ? [70, 70, 70] : [190, 190, 190];
    for (let i = 0; i < 6; i++) {
      const y = plotRect.y + (i * plotRect.height) / 6;
      fillRect(image, 12, Math.round(y), 34, 9, ink);
    }
    for (let i = 0; i < 6; i++) {
      const x = plotRect.x + (i * plotRect.width) / 6;
      fillRect(image, Math.round(x), IMAGE_HEIGHT - 30, 40, 9, ink);
    }
  }

  const series = makeSeries(style.seed, plotRect.width);
  const truth: (number | null)[] = new Array(IMAGE_WIDTH).fill(null);
  const lineYs: number[] = series.map((v) => plotRect.y + (1 - v) * (plotRect.height - 1));

  if (style.areaFill) {
    for (let i = 0; i < lineYs.length; i++) {
      const x = plotRect.x + i;
      for (let y = Math.round(lineYs[i]); y < plotRect.y + plotRect.height; y++) {
        blendPx(image, x, y, style.areaFill.color, style.areaFill.alpha);
      }
    }
  }

  const half = style.lineWidth / 2;
  for (let i = 0; i < lineYs.length; i++) {
    const x = plotRect.x + i;
    const y = lineYs[i];
    truth[x] = y;

    // Span to the neighbour so steep segments stay connected.
    const yNext = i + 1 < lineYs.length ? lineYs[i + 1] : y;
    const top = Math.round(Math.min(y, yNext) - half);
    const bottom = Math.round(Math.max(y, yNext) + half);
    for (let py = top; py <= bottom; py++) setPx(image, x, py, style.line);
  }

  if (style.noise && style.noise > 0) {
    const rng = mulberry32(style.seed + 977);
    const amp = style.noise * 255;
    for (let i = 0; i < image.data.length; i += 4) {
      const jitter = (rng() - 0.5) * amp;
      image.data[i] = Math.max(0, Math.min(255, image.data[i] + jitter));
      image.data[i + 1] = Math.max(0, Math.min(255, image.data[i + 1] + jitter));
      image.data[i + 2] = Math.max(0, Math.min(255, image.data[i + 2] + jitter));
    }
  }

  return { style, image, truth, plotRect };
}

export const CHART_STYLES: ChartStyle[] = [
  {
    id: "dark-terminal",
    label: "Dark terminal",
    hint: "Cyan line on a dark grid — TradingView-ish",
    bg: [18, 22, 33],
    line: [64, 220, 255],
    lineWidth: 2,
    grid: { color: [38, 44, 60], spacing: 60 },
    axisFurniture: true,
    seed: 11,
  },
  {
    id: "light-broker",
    label: "Light broker",
    hint: "Blue line on white with gridlines — Yahoo-ish",
    bg: [252, 252, 252],
    line: [36, 92, 224],
    lineWidth: 2,
    grid: { color: [226, 226, 232], spacing: 55 },
    axisFurniture: true,
    seed: 23,
  },
  {
    id: "area-fill",
    label: "Filled area",
    hint: "Green line with shaded area under it — Groww/Zerodha-ish",
    bg: [255, 255, 255],
    line: [22, 163, 74],
    lineWidth: 3,
    areaFill: { color: [22, 163, 74], alpha: 0.28 },
    axisFurniture: true,
    seed: 37,
  },
  {
    id: "thick-red",
    label: "Thick red",
    hint: "Heavy red stroke on dark — a bad day, zoomed in",
    bg: [12, 12, 16],
    line: [239, 68, 68],
    lineWidth: 5,
    grid: { color: [32, 32, 40], spacing: 70 },
    axisFurniture: true,
    seed: 53,
  },
  {
    id: "noisy-print",
    label: "Photographed print",
    hint: "Black line on paper, shot with a phone — noisy, monochrome",
    bg: [238, 236, 230],
    line: [24, 24, 26],
    lineWidth: 3,
    noise: 0.06,
    axisFurniture: true,
    seed: 71,
  },
];

export function buildFixture(styleId: string): ChartFixture {
  const style = CHART_STYLES.find((s) => s.id === styleId);
  if (!style) throw new Error(`Unknown chart style: ${styleId}`);
  return renderChartFixture(style);
}

export function buildAllFixtures(): ChartFixture[] {
  return CHART_STYLES.map(renderChartFixture);
}
