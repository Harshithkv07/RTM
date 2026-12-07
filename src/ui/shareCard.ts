import type { Preset } from "../data/presets";

export interface ShareCardData {
  preset: Preset | undefined;
  score: number;
  distancePct: number;
  crashes: number;
  tricks: number;
  timeMs: number;
  vehicleName: string;
  /** Normalised ride path, 0..1 in both axes, y already screen-oriented (0 = top). */
  path: { x: number; y: number }[];
}

const W = 1080;
const H = 1080;

function hexToCss(hex: string | undefined): string {
  return hex ?? "#4fd1ff";
}

/**
 * Draws the shareable summary card. Kept separate from the share plumbing so
 * the drawing can be exercised on any canvas.
 */
export function drawShareCard(canvas: HTMLCanvasElement, data: ShareCardData): void {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas context unavailable");

  const accent = hexToCss(data.preset?.heroColor);

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, accent);
  bg.addColorStop(0.55, "#141420");
  bg.addColorStop(1, "#0b0b12");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "#f5f5f0";
  ctx.font = "700 34px system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.fillText("RIDE THE MARKETS", 72, 110);

  ctx.font = "800 84px system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
  wrapText(ctx, data.preset?.title ?? "Free ride", 72, 210, W - 144, 92);

  ctx.font = "400 34px system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.fillStyle = "rgba(245,245,240,0.75)";
  const sub = [data.preset?.ticker, data.preset?.period].filter(Boolean).join(" · ");
  if (sub) ctx.fillText(sub, 72, 360);

  drawPath(ctx, data, accent);

  // Score block
  ctx.fillStyle = "#f5f5f0";
  ctx.font = "800 190px system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.fillText(data.score.toLocaleString("en-US"), 72, 900);

  ctx.font = "600 32px system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.fillStyle = "rgba(245,245,240,0.7)";
  ctx.fillText("RIDE SCORE", 78, 940);

  const stats = [
    `${Math.round(data.distancePct * 100)}% distance`,
    `${data.tricks} trick${data.tricks === 1 ? "" : "s"}`,
    `${data.crashes} crash${data.crashes === 1 ? "" : "es"}`,
    data.vehicleName,
  ];
  ctx.font = "500 30px system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.fillStyle = "rgba(245,245,240,0.85)";
  ctx.fillText(stats.join("   ·   "), 72, 1010);
}

/** The ride path, with a marker where the run ended. */
function drawPath(ctx: CanvasRenderingContext2D, data: ShareCardData, accent: string): void {
  const left = 72;
  const right = W - 72;
  const top = 430;
  const bottom = 700;
  const width = right - left;
  const height = bottom - top;

  ctx.strokeStyle = "rgba(245,245,240,0.18)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(left, bottom);
  ctx.lineTo(right, bottom);
  ctx.stroke();

  if (data.path.length < 2) return;

  ctx.strokeStyle = accent;
  ctx.lineWidth = 8;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  data.path.forEach((p, i) => {
    const x = left + p.x * width;
    const y = top + p.y * height;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  const end = data.path[data.path.length - 1];
  const ex = left + end.x * width;
  const ey = top + end.y * height;

  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(ex, ey, 16, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "rgba(255,255,255,0.45)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(ex, ey, 30, 0, Math.PI * 2);
  ctx.stroke();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): void {
  const words = text.split(" ");
  let line = "";
  let cursorY = y;

  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && line) {
      ctx.fillText(line, x, cursorY);
      line = word;
      cursorY += lineHeight;
    } else {
      line = candidate;
    }
  }
  if (line) ctx.fillText(line, x, cursorY);
}

export async function canvasToPngFile(canvas: HTMLCanvasElement, filename: string): Promise<File | null> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  return blob ? new File([blob], filename, { type: "image/png" }) : null;
}

/**
 * Shares the card as an image when the platform supports file sharing, falling
 * back to text-only sharing, and finally to a download. Every branch is a
 * user-initiated action; nothing here fires on its own.
 */
export async function shareRideCard(data: ShareCardData, text: string): Promise<void> {
  const canvas = document.createElement("canvas");
  drawShareCard(canvas, data);

  const file = await canvasToPngFile(canvas, "ride-the-markets.png");
  const nav = navigator as Navigator & {
    canShare?: (data: ShareData & { files?: File[] }) => boolean;
  };

  if (file && nav.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text } as ShareData);
      return;
    } catch {
      return; // user dismissed the sheet
    }
  }

  if (navigator.share) {
    try {
      await navigator.share({ text });
      return;
    } catch {
      return;
    }
  }

  // No share sheet (desktop browsers, mostly) — hand them the image instead.
  const url = canvas.toDataURL("image/png");
  const link = document.createElement("a");
  link.href = url;
  link.download = "ride-the-markets.png";
  link.click();
}
