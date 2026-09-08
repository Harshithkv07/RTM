import type { Preset } from "../data/presets";

export interface ResultsData {
  score: number;
  isNewBest: boolean;
  distancePct: number;
  timeMs: number;
  crashes: number;
  /** Headline for rides that aren't a preset (e.g. an imported chart). */
  customTitle?: string;
}

export interface ResultsCallbacks {
  onRetry: () => void;
  onTryAnother: () => void;
  onShare: () => void;
}

export class ResultsUI {
  private readonly frame: HTMLElement;
  private readonly preset: Preset | undefined;
  private readonly data: ResultsData;
  private readonly callbacks: ResultsCallbacks;
  private root: HTMLElement | null = null;

  constructor(frame: HTMLElement, preset: Preset | undefined, data: ResultsData, callbacks: ResultsCallbacks) {
    this.frame = frame;
    this.preset = preset;
    this.data = data;
    this.callbacks = callbacks;
  }

  mount(): void {
    const root = document.createElement("div");
    root.className = "ui-screen";

    const screen = document.createElement("div");
    screen.className = "results-screen";
    if (this.preset) screen.style.setProperty("--accent", this.preset.heroColor);

    const seconds = (this.data.timeMs / 1000).toFixed(1);

    screen.innerHTML = `
      <p class="results-headline">${this.preset?.title ?? this.data.customTitle ?? "Ride complete"}</p>
      <p class="results-score">${this.data.score}</p>
      <p class="results-best">${this.data.isNewBest ? "New best!" : "Ride score"}</p>
      <div class="results-stats">
        <div class="results-stat"><span class="value">${Math.round(this.data.distancePct * 100)}%</span><span class="label">Distance</span></div>
        <div class="results-stat"><span class="value">${seconds}s</span><span class="label">Time</span></div>
        <div class="results-stat"><span class="value">${this.data.crashes}</span><span class="label">Crashes</span></div>
      </div>
      <div class="results-actions">
        <button class="ui-btn" data-action="retry">Retry</button>
        <button class="ui-btn ui-btn--ghost" data-action="share">Share</button>
        <button class="ui-btn ui-btn--ghost" data-action="another">Try another</button>
      </div>
    `;

    screen.querySelector('[data-action="retry"]')!.addEventListener("click", () => this.callbacks.onRetry());
    screen.querySelector('[data-action="another"]')!.addEventListener("click", () => this.callbacks.onTryAnother());
    screen.querySelector('[data-action="share"]')!.addEventListener("click", () => this.callbacks.onShare());

    root.appendChild(screen);
    this.frame.appendChild(root);
    this.root = root;
  }

  destroy(): void {
    this.root?.remove();
    this.root = null;
  }
}
