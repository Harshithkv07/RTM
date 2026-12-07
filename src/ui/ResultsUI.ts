import type { Preset } from "../data/presets";

export interface ResultsData {
  score: number;
  isNewBest: boolean;
  distancePct: number;
  timeMs: number;
  crashes: number;
  tricks: number;
  trickPoints: number;
  /** "Double Backflip +1350", or empty if nothing was landed. */
  bestTrick: string;
  coins: number;
  coinsTotal: number;
  completed: boolean;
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

    const d = this.data;
    const totalSeconds = Math.round(d.timeMs / 1000);
    const time = `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, "0")}`;
    const verdict = d.completed ? "Finished" : d.crashes > 0 ? "Wiped out" : "Ride over";
    const stat = (value: string, label: string) =>
      `<div class="results-stat"><span class="value">${value}</span><span class="label">${label}</span></div>`;

    screen.innerHTML = `
      <div class="results-main">
        <p class="results-headline">${this.preset?.title ?? "Ride complete"} &middot; ${verdict}</p>
        <p class="results-score">${d.score.toLocaleString("en-US")}</p>
        <p class="results-best">${d.isNewBest ? "New best!" : "Ride score"}</p>
        ${d.bestTrick ? `<p class="results-best-trick">Best trick: ${d.bestTrick}</p>` : ""}
        <div class="results-actions">
          <button class="ui-btn" data-action="retry">Retry</button>
          <button class="ui-btn ui-btn--ghost" data-action="share">Share</button>
          <button class="ui-btn ui-btn--ghost" data-action="another">Try another</button>
        </div>
      </div>
      <div class="results-stats">
        ${stat(`${Math.round(d.distancePct * 100)}%`, "Distance")}
        ${stat(time, "Time")}
        ${stat(String(d.tricks), "Tricks")}
        ${stat(d.trickPoints.toLocaleString("en-US"), "Trick pts")}
        ${stat(`${d.coins}/${d.coinsTotal}`, "Coins")}
        ${stat(String(d.crashes), "Crashes")}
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
