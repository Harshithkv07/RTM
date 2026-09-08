export interface TerrainPoint {
  x: number;
  y: number;
}

export interface TerrainPreset {
  SMOOTH_WINDOW: number;
  VOLATILITY_FACTOR: number;
  MAX_SLOPE_DEG: number;
  TEXTURE_FREQ: number;
  TEXTURE_AMP: number;
}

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

// Exponent is `factor` itself, not `1/factor`: for deltas in (0,1), an exponent
// > 1 shrinks small deltas much faster than big ones, widening the contrast
// between noise and drama. (The inverse exponent does the opposite — it was
// tried and disproven by a unit test below.)
export function amplifyVolatility(values: number[], factor: number): number[] {
  if (values.length === 0) return [];
  const deltas: number[] = [0];
  for (let i = 1; i < values.length; i++) {
    const delta = values[i] - values[i - 1];
    deltas.push(Math.sign(delta) * Math.pow(Math.abs(delta), factor));
  }
  const cumulative: number[] = [values[0]];
  for (let i = 1; i < deltas.length; i++) {
    cumulative.push(cumulative[i - 1] + deltas[i]);
  }
  return normalize(cumulative);
}

/**
 * Caps the rise/run between consecutive points to `maxSlopeDeg`, given the
 * real pixel dimensions the series will eventually be scaled to. Redistributes
 * (clamps) steep runs into a gentler ramp, then lightly smooths the clamp
 * boundaries so they blend instead of forming a hard "wall" kink.
 */
export function capGradient(
  values: number[],
  maxSlopeDeg: number,
  worldWidth: number,
  worldHeight: number,
  easeWindow: number
): number[] {
  const n = values.length;
  if (n < 2) return values.slice();

  const dx = worldWidth / (n - 1);
  const maxSlope = Math.tan(degToRad(maxSlopeDeg));
  const maxDeltaNormalized = (maxSlope * dx) / worldHeight;

  const clamped = values.slice();
  for (let i = 1; i < n; i++) {
    const delta = clamped[i] - clamped[i - 1];
    if (Math.abs(delta) > maxDeltaNormalized) {
      clamped[i] = clamped[i - 1] + Math.sign(delta) * maxDeltaNormalized;
    }
  }

  return smooth(clamped, easeWindow);
}

// `frequency` is the total phase span (in radians) across the WHOLE series,
// not per-point — so a dense 1000-point dataset and a sparse 30-point one get
// the same physical bump wavelength once scaled to world space. Scaling phase
// by raw index instead (`i * frequency`) was the original approach, but it
// makes bump wavelength inversely proportional to point count: dense presets
// (782+ points) got sub-10px wavelength noise, i.e. a sawtooth steeper than
// any bike could ride. Caught by riding the 1929-crash preset and finding
// adjacent 8px-apart ground segments swinging between -51° and +52°.
export function addTexture(values: number[], frequency: number, amplitude: number): number[] {
  if (amplitude === 0) return values.slice();
  const denom = Math.max(1, values.length - 1);
  return values.map((v, i) => {
    const t = (i / denom) * frequency;
    const noise = Math.sin(t) * 0.5 + Math.sin(t * 2.7 + 1.3) * 0.3 + Math.sin(t * 5.1 + 2.7) * 0.2;
    return v + noise * amplitude;
  });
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

const GRADIENT_EASE_WINDOW = 5;

export class TerrainGenerator {
  generate(prices: number[], preset: TerrainPreset, worldWidth: number, worldHeight: number): TerrainPoint[] {
    const normalized = normalize(prices);
    const smoothed = smooth(normalized, preset.SMOOTH_WINDOW);
    const amplified = amplifyVolatility(smoothed, preset.VOLATILITY_FACTOR);
    // Texture runs BEFORE the gradient cap (not after, as originally written) so the
    // cap's job — "nothing here exceeds a rideable slope" — actually holds for the
    // final output, instead of being undermined by noise layered on afterward.
    const textured = addTexture(amplified, preset.TEXTURE_FREQ, preset.TEXTURE_AMP);
    const capped = capGradient(textured, preset.MAX_SLOPE_DEG, worldWidth, worldHeight, GRADIENT_EASE_WINDOW);
    return toWorldSpace(capped, worldWidth, worldHeight);
  }
}
