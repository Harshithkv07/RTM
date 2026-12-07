export interface PriceSeries {
  ticker: string;
  period: string;
  currency: string;
  source?: string;
  data: { t: number; price: number }[];
}

const cache = new Map<string, Promise<PriceSeries>>();

/** Fetches a map's data file once per session; menu tiles and the story card share it. */
export function loadPriceSeries(dataFile: string): Promise<PriceSeries> {
  let pending = cache.get(dataFile);
  if (!pending) {
    pending = fetch(dataFile).then((res) => {
      if (!res.ok) throw new Error(`${dataFile}: HTTP ${res.status}`);
      return res.json() as Promise<PriceSeries>;
    });
    cache.set(dataFile, pending);
    pending.catch(() => cache.delete(dataFile));
  }
  return pending;
}

const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * Draws the price line into an SVG with a `0 0 100 <height>` viewBox. `fill`
 * adds a soft area under the line in the same colour.
 */
export function drawSparkline(
  svg: SVGSVGElement,
  prices: number[],
  options: { color: string; height: number; samples?: number; fill?: boolean; strokeWidth?: number }
): void {
  if (prices.length < 2) return;
  const samples = options.samples ?? 80;
  const step = Math.max(1, Math.floor(prices.length / samples));
  const sampled = prices.filter((_, i) => i % step === 0);
  if (sampled[sampled.length - 1] !== prices[prices.length - 1]) sampled.push(prices[prices.length - 1]);

  const min = Math.min(...sampled);
  const max = Math.max(...sampled);
  const range = max - min || 1;
  const h = options.height;
  const pad = h * 0.08;

  const coords = sampled.map((p, i) => {
    const x = (i / (sampled.length - 1)) * 100;
    const y = h - pad - ((p - min) / range) * (h - pad * 2);
    return [x, y] as const;
  });
  const points = coords.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");

  if (options.fill) {
    const area = document.createElementNS(SVG_NS, "polygon");
    area.setAttribute("points", `0,${h} ${points} 100,${h}`);
    area.setAttribute("fill", options.color);
    area.setAttribute("fill-opacity", "0.14");
    svg.appendChild(area);
  }

  const line = document.createElementNS(SVG_NS, "polyline");
  line.setAttribute("points", points);
  line.setAttribute("fill", "none");
  line.setAttribute("stroke", options.color);
  line.setAttribute("stroke-width", String(options.strokeWidth ?? 1.5));
  line.setAttribute("stroke-linecap", "round");
  line.setAttribute("stroke-linejoin", "round");
  line.setAttribute("vector-effect", "non-scaling-stroke");
  svg.appendChild(line);
}

const CURRENCY_SYMBOLS: Record<string, string> = { USD: "$", INR: "₹", JPY: "¥", EUR: "€", GBP: "£" };

export function formatPrice(price: number, currency: string): string {
  const symbol = CURRENCY_SYMBOLS[currency] ?? "";
  const digits = price >= 1000 ? 0 : 2;
  const body = price.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return symbol ? `${symbol}${body}` : `${body} ${currency}`;
}

export function formatPct(fraction: number): string {
  const pct = fraction * 100;
  const sign = pct > 0 ? "+" : "";
  return `${sign}${pct.toFixed(Math.abs(pct) >= 100 ? 0 : 1)}%`;
}
