import {
  ChartExtractor,
  confidenceBand,
  confidenceMessage,
  fillGaps,
  smoothCurve,
  toPricePoints,
  type CropRect,
  type ExtractionResult,
  type RgbaImage,
} from "../systems/ChartExtractor";
import { CHART_STYLES, buildFixture } from "../lib/chartFixtures";
import { fileToRgbaImage, rgbaImageToCanvas } from "../lib/imageLoading";

export interface ImportCallbacks {
  onRide: (prices: number[], title: string) => void;
  onBack: () => void;
}

type Mode = "landing" | "cropping" | "extracting" | "preview" | "tracing";

const HANDLE_HIT_PX = 26;
const MIN_TRACE_POINTS = 8;

export class ImportUI {
  private readonly frame: HTMLElement;
  private readonly callbacks: ImportCallbacks;
  private readonly extractor = new ChartExtractor();

  private root: HTMLElement | null = null;
  private mode: Mode = "landing";

  private image: RgbaImage | null = null;
  private imageCanvas: HTMLCanvasElement | null = null;
  private sourceLabel = "Imported chart";

  private canvas: HTMLCanvasElement | null = null;

  private crop: CropRect = { x: 0, y: 0, width: 0, height: 0 };
  private dragMode: "none" | "move" | "new" | "resize" = "none";
  private dragCorner: { x: "x0" | "x1"; y: "y0" | "y1" } | null = null;
  private dragStart = { x: 0, y: 0, crop: { x: 0, y: 0, width: 0, height: 0 } };

  private result: ExtractionResult | null = null;
  private tracePoints: { x: number; y: number }[] = [];

  constructor(frame: HTMLElement, callbacks: ImportCallbacks) {
    this.frame = frame;
    this.callbacks = callbacks;
  }

  mount(): void {
    const root = document.createElement("div");
    root.className = "ui-screen import-screen";
    this.frame.appendChild(root);
    this.root = root;
    this.render();
  }

  destroy(): void {
    this.root?.remove();
    this.root = null;
  }

  // ------------------------------------------------------------------ rendering

  private render(): void {
    const root = this.root;
    if (!root) return;
    root.replaceChildren();

    const header = document.createElement("div");
    header.className = "import-header";
    header.innerHTML = `<h1 class="import-title">Ride your own chart</h1>`;
    root.appendChild(header);

    const body = document.createElement("div");
    body.className = "import-body";
    root.appendChild(body);

    if (this.mode === "landing") this.renderLanding(body);
    else if (this.mode === "cropping") this.renderCropping(body);
    else if (this.mode === "extracting") this.renderExtracting(body);
    else if (this.mode === "preview") this.renderPreview(body);
    else this.renderTracing(body);
  }

  private renderLanding(body: HTMLElement): void {
    body.innerHTML = `
      <p class="import-hint">Photograph a chart on a screen or paper, pick a screenshot, or try one of the samples.</p>
      <div class="import-actions">
        <button class="ui-btn" data-action="camera">Take a photo</button>
        <button class="ui-btn" data-action="gallery">Choose from gallery</button>
        <button class="ui-btn ui-btn--ghost" data-action="manual">Trace manually</button>
      </div>
      <p class="import-subhead">Sample charts</p>
      <div class="import-samples"></div>
      <div class="import-actions">
        <button class="ui-btn ui-btn--ghost" data-action="back">Back to menu</button>
      </div>
    `;

    const samples = body.querySelector<HTMLElement>(".import-samples")!;
    for (const style of CHART_STYLES) {
      const tile = document.createElement("button");
      tile.className = "import-sample";
      tile.innerHTML = `<span class="import-sample-label">${style.label}</span><span class="import-sample-hint">${style.hint}</span>`;
      tile.addEventListener("click", () => this.loadFixture(style.id));
      samples.appendChild(tile);
    }

    body.querySelector('[data-action="camera"]')!.addEventListener("click", () => this.pickFile(true, "cropping"));
    body.querySelector('[data-action="gallery"]')!.addEventListener("click", () => this.pickFile(false, "cropping"));
    body.querySelector('[data-action="manual"]')!.addEventListener("click", () => this.pickFile(false, "tracing"));
    body.querySelector('[data-action="back"]')!.addEventListener("click", () => this.callbacks.onBack());
  }

  private renderCropping(body: HTMLElement): void {
    body.innerHTML = `
      <p class="import-hint">Drag the box around just the graph line — leave the axes outside.</p>
      <div class="import-stage"></div>
      <div class="import-actions">
        <button class="ui-btn" data-action="extract">Extract</button>
        <button class="ui-btn ui-btn--ghost" data-action="manual">Trace manually</button>
        <button class="ui-btn ui-btn--ghost" data-action="back">Back</button>
      </div>
    `;

    this.mountCanvas(body.querySelector<HTMLElement>(".import-stage")!, true);

    body.querySelector('[data-action="extract"]')!.addEventListener("click", () => void this.runExtraction());
    body.querySelector('[data-action="manual"]')!.addEventListener("click", () => this.setMode("tracing"));
    body.querySelector('[data-action="back"]')!.addEventListener("click", () => this.setMode("landing"));
  }

  private renderExtracting(body: HTMLElement): void {
    body.innerHTML = `
      <div class="import-spinner-wrap">
        <div class="import-spinner"></div>
        <p class="import-hint">Reading the line…</p>
      </div>
    `;
  }

  private renderPreview(body: HTMLElement): void {
    const result = this.result;
    if (!result) {
      this.setMode("cropping");
      return;
    }

    const band = confidenceBand(result.confidence);
    const pct = Math.round(result.confidence * 100);

    body.innerHTML = `
      <div class="import-badge import-badge--${band}">
        <strong>${confidenceMessage(band)}</strong>
        <span>${pct}% confidence · ${result.diagnostics.coveragePct.toFixed(0)}% covered · ${result.diagnostics.detectedColor}</span>
      </div>
      <div class="import-stage"></div>
      ${band === "poor" ? `<p class="import-hint">Detection was rough. A manual trace will probably be quicker.</p>` : ""}
      <div class="import-actions">
        <button class="ui-btn" data-action="ride">Ride it</button>
        <button class="ui-btn ui-btn--ghost" data-action="recrop">Retry crop</button>
        <button class="ui-btn ui-btn--ghost" data-action="manual">Trace manually</button>
      </div>
    `;

    this.mountCanvas(body.querySelector<HTMLElement>(".import-stage")!, false);
    this.drawPreviewOverlay();

    body.querySelector('[data-action="ride"]')!.addEventListener("click", () => this.rideExtraction());
    body.querySelector('[data-action="recrop"]')!.addEventListener("click", () => this.setMode("cropping"));
    body.querySelector('[data-action="manual"]')!.addEventListener("click", () => this.setMode("tracing"));
  }

  private renderTracing(body: HTMLElement): void {
    body.innerHTML = `
      <p class="import-hint">Drag across the line from left to right. Your points get snapped and smoothed.</p>
      <div class="import-stage"></div>
      <div class="import-actions">
        <button class="ui-btn" data-action="ride">Ride it</button>
        <button class="ui-btn ui-btn--ghost" data-action="clear">Clear</button>
        <button class="ui-btn ui-btn--ghost" data-action="back">Back</button>
      </div>
    `;

    this.tracePoints = [];
    this.mountCanvas(body.querySelector<HTMLElement>(".import-stage")!, false);
    this.attachTraceHandlers();

    body.querySelector('[data-action="ride"]')!.addEventListener("click", () => this.rideTrace());
    body.querySelector('[data-action="clear"]')!.addEventListener("click", () => {
      this.tracePoints = [];
      this.drawBase();
    });
    body.querySelector('[data-action="back"]')!.addEventListener("click", () => this.setMode("landing"));
  }

  // --------------------------------------------------------------------- canvas

  private mountCanvas(stage: HTMLElement, interactiveCrop: boolean): void {
    const image = this.image;
    if (!image) return;

    const canvas = document.createElement("canvas");
    canvas.className = "import-canvas";
    stage.appendChild(canvas);
    this.canvas = canvas;

    // Size the backing store to the image, and let CSS scale it to fit the frame.
    canvas.width = image.width;
    canvas.height = image.height;

    this.drawBase();
    if (interactiveCrop) this.attachCropHandlers();
  }

  private drawBase(): void {
    const canvas = this.canvas;
    const source = this.imageCanvas;
    if (!canvas || !source) return;

    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(source, 0, 0);

    if (this.mode === "cropping") this.drawCropOverlay(ctx);
    if (this.mode === "tracing") this.drawTraceOverlay(ctx);
  }

  private drawCropOverlay(ctx: CanvasRenderingContext2D): void {
    const { x, y, width, height } = this.crop;
    const canvas = ctx.canvas;

    ctx.save();
    ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
    ctx.beginPath();
    ctx.rect(0, 0, canvas.width, canvas.height);
    ctx.rect(x, y, width, height);
    ctx.fill("evenodd");

    ctx.strokeStyle = "#4fd1ff";
    ctx.lineWidth = Math.max(2, canvas.width / 300);
    ctx.strokeRect(x, y, width, height);

    const r = Math.max(6, canvas.width / 110);
    ctx.fillStyle = "#4fd1ff";
    for (const cx of [x, x + width]) {
      for (const cy of [y, y + height]) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawPreviewOverlay(): void {
    const canvas = this.canvas;
    const result = this.result;
    if (!canvas || !result) return;

    const ctx = canvas.getContext("2d")!;
    // The curve is in cropped+downscaled space; map it back onto the full image.
    const sx = this.crop.width / result.width;
    const sy = this.crop.height / result.height;

    ctx.save();
    ctx.strokeStyle = "#3dff87";
    ctx.lineWidth = Math.max(2, canvas.width / 320);
    ctx.beginPath();
    let drawing = false;
    result.curve.forEach((y, i) => {
      if (y === null) {
        drawing = false;
        return;
      }
      const px = this.crop.x + i * sx;
      const py = this.crop.y + y * sy;
      if (!drawing) {
        ctx.moveTo(px, py);
        drawing = true;
      } else {
        ctx.lineTo(px, py);
      }
    });
    ctx.stroke();
    ctx.restore();
  }

  private drawTraceOverlay(ctx: CanvasRenderingContext2D): void {
    if (this.tracePoints.length < 2) return;
    ctx.save();
    ctx.strokeStyle = "#3dff87";
    ctx.lineWidth = Math.max(3, ctx.canvas.width / 260);
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(this.tracePoints[0].x, this.tracePoints[0].y);
    for (const p of this.tracePoints.slice(1)) ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.restore();
  }

  /** Canvas CSS pixels -> image pixels. */
  private toImageCoordsFactor(): number {
    const canvas = this.canvas;
    if (!canvas) return 1;
    const rect = canvas.getBoundingClientRect();
    return rect.width > 0 ? canvas.width / rect.width : 1;
  }

  private eventToImage(e: PointerEvent): { x: number; y: number } {
    const canvas = this.canvas!;
    const rect = canvas.getBoundingClientRect();
    const factor = this.toImageCoordsFactor();
    return { x: (e.clientX - rect.left) * factor, y: (e.clientY - rect.top) * factor };
  }

  // ----------------------------------------------------------------- crop input

  private attachCropHandlers(): void {
    const canvas = this.canvas;
    if (!canvas) return;

    canvas.addEventListener("pointerdown", (e) => {
      canvas.setPointerCapture(e.pointerId);
      const p = this.eventToImage(e);
      const hit = this.hitTestCorner(p);

      if (hit) {
        this.dragMode = "resize";
        this.dragCorner = hit;
      } else if (this.isInsideCrop(p)) {
        this.dragMode = "move";
      } else {
        this.dragMode = "new";
        this.crop = { x: p.x, y: p.y, width: 0, height: 0 };
      }

      this.dragStart = { x: p.x, y: p.y, crop: { ...this.crop } };
      this.drawBase();
    });

    canvas.addEventListener("pointermove", (e) => {
      if (this.dragMode === "none") return;
      const p = this.eventToImage(e);
      const dx = p.x - this.dragStart.x;
      const dy = p.y - this.dragStart.y;

      if (this.dragMode === "move") {
        this.crop = { ...this.dragStart.crop, x: this.dragStart.crop.x + dx, y: this.dragStart.crop.y + dy };
      } else if (this.dragMode === "new") {
        this.crop = {
          x: Math.min(this.dragStart.x, p.x),
          y: Math.min(this.dragStart.y, p.y),
          width: Math.abs(dx),
          height: Math.abs(dy),
        };
      } else if (this.dragMode === "resize" && this.dragCorner) {
        const c = this.dragStart.crop;
        let x0 = c.x;
        let y0 = c.y;
        let x1 = c.x + c.width;
        let y1 = c.y + c.height;
        if (this.dragCorner.x === "x0") x0 = p.x;
        else x1 = p.x;
        if (this.dragCorner.y === "y0") y0 = p.y;
        else y1 = p.y;
        this.crop = {
          x: Math.min(x0, x1),
          y: Math.min(y0, y1),
          width: Math.abs(x1 - x0),
          height: Math.abs(y1 - y0),
        };
      }

      this.clampCrop();
      this.drawBase();
    });

    const end = () => {
      this.dragMode = "none";
      this.dragCorner = null;
    };
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
  }

  private hitTestCorner(p: { x: number; y: number }): { x: "x0" | "x1"; y: "y0" | "y1" } | null {
    const { x, y, width, height } = this.crop;
    const tolerance = HANDLE_HIT_PX * this.toImageCoordsFactor();
    const corners: { x: "x0" | "x1"; y: "y0" | "y1"; px: number; py: number }[] = [
      { x: "x0", y: "y0", px: x, py: y },
      { x: "x1", y: "y0", px: x + width, py: y },
      { x: "x0", y: "y1", px: x, py: y + height },
      { x: "x1", y: "y1", px: x + width, py: y + height },
    ];

    for (const c of corners) {
      if (Math.hypot(p.x - c.px, p.y - c.py) <= tolerance) return { x: c.x, y: c.y };
    }
    return null;
  }

  private isInsideCrop(p: { x: number; y: number }): boolean {
    return (
      p.x >= this.crop.x &&
      p.x <= this.crop.x + this.crop.width &&
      p.y >= this.crop.y &&
      p.y <= this.crop.y + this.crop.height
    );
  }

  private clampCrop(): void {
    const image = this.image;
    if (!image) return;
    const minSize = 24;

    let { x, y, width, height } = this.crop;
    width = Math.max(minSize, Math.min(width, image.width));
    height = Math.max(minSize, Math.min(height, image.height));
    x = Math.max(0, Math.min(x, image.width - width));
    y = Math.max(0, Math.min(y, image.height - height));
    this.crop = { x, y, width, height };
  }

  // ---------------------------------------------------------------- trace input

  private attachTraceHandlers(): void {
    const canvas = this.canvas;
    if (!canvas) return;
    let drawing = false;

    canvas.addEventListener("pointerdown", (e) => {
      canvas.setPointerCapture(e.pointerId);
      drawing = true;
      this.tracePoints = [this.eventToImage(e)];
      this.drawBase();
    });

    canvas.addEventListener("pointermove", (e) => {
      if (!drawing) return;
      this.tracePoints.push(this.eventToImage(e));
      this.drawBase();
    });

    const end = () => {
      drawing = false;
    };
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
  }

  // -------------------------------------------------------------------- actions

  private setMode(mode: Mode): void {
    this.mode = mode;
    this.render();
  }

  private pickFile(useCamera: boolean, nextMode: Mode): void {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    if (useCamera) input.setAttribute("capture", "environment");

    input.addEventListener("change", () => {
      const file = input.files?.[0];
      if (!file) return;
      void this.loadFile(file, nextMode);
    });

    input.click();
  }

  private async loadFile(file: File, nextMode: Mode): Promise<void> {
    try {
      const image = await fileToRgbaImage(file);
      this.setImage(image, file.name || "Imported chart");
      this.setMode(nextMode);
    } catch {
      window.alert("Couldn't read that image. Try a different file.");
    }
  }

  private loadFixture(styleId: string): void {
    const fixture = buildFixture(styleId);
    this.setImage(fixture.image, fixture.style.label);
    // Start the crop box on the real plot area so samples are a one-tap demo.
    this.crop = { ...fixture.plotRect };
    this.setMode("cropping");
  }

  private setImage(image: RgbaImage, label: string): void {
    this.image = image;
    this.imageCanvas = rgbaImageToCanvas(image);
    this.sourceLabel = label;
    this.result = null;
    this.crop = {
      x: Math.round(image.width * 0.08),
      y: Math.round(image.height * 0.08),
      width: Math.round(image.width * 0.84),
      height: Math.round(image.height * 0.84),
    };
  }

  private async runExtraction(): Promise<void> {
    const image = this.image;
    if (!image) return;

    this.setMode("extracting");
    // Yield a frame so the spinner actually paints before the synchronous work.
    await new Promise((resolve) => window.setTimeout(resolve, 30));

    try {
      this.result = await this.extractor.extract(image, this.crop);
      this.setMode("preview");
    } catch {
      window.alert("Extraction failed. Try a manual trace.");
      this.setMode("cropping");
    }
  }

  private rideExtraction(): void {
    const result = this.result;
    if (!result || result.points.length < 2) return;
    this.callbacks.onRide(
      result.points.map((p) => p.price),
      this.sourceLabel
    );
  }

  private rideTrace(): void {
    const image = this.image;
    if (!image || this.tracePoints.length < MIN_TRACE_POINTS) {
      window.alert("Trace a bit more of the line first.");
      return;
    }

    // Snap the freehand stroke onto one y per column, then reuse the extractor's
    // own gap-filling and smoothing so a traced curve and a detected one are the
    // same kind of data downstream.
    const xs = this.tracePoints.map((p) => p.x);
    const minX = Math.max(0, Math.floor(Math.min(...xs)));
    const maxX = Math.min(image.width - 1, Math.ceil(Math.max(...xs)));
    const width = maxX - minX + 1;
    if (width < MIN_TRACE_POINTS) {
      window.alert("Trace a bit more of the line first.");
      return;
    }

    const sums = new Float64Array(width);
    const counts = new Float64Array(width);
    for (const p of this.tracePoints) {
      const col = Math.round(p.x) - minX;
      if (col < 0 || col >= width) continue;
      sums[col] += p.y;
      counts[col] += 1;
    }

    const raw: (number | null)[] = Array.from({ length: width }, (_, i) =>
      counts[i] > 0 ? sums[i] / counts[i] : null
    );
    const curve = smoothCurve(fillGaps(raw, width), 7);
    const points = toPricePoints(curve, image.height);

    if (points.length < 2) {
      window.alert("That trace was too short to ride.");
      return;
    }

    this.callbacks.onRide(
      points.map((p) => p.price),
      `${this.sourceLabel} (traced)`
    );
  }
}
