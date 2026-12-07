import type { Preset } from "../data/presets";
import { getBestScore } from "../lib/storage";
import { drawSparkline, formatPct, formatPrice, loadPriceSeries } from "./chartPreview";

export interface StoryCardCallbacks {
  onRide: () => void;
  onBack: () => void;
}

export class StoryCardUI {
  private readonly frame: HTMLElement;
  private readonly preset: Preset;
  private readonly callbacks: StoryCardCallbacks;
  private root: HTMLElement | null = null;

  constructor(frame: HTMLElement, preset: Preset, callbacks: StoryCardCallbacks) {
    this.frame = frame;
    this.preset = preset;
    this.callbacks = callbacks;
  }

  mount(): void {
    const root = document.createElement("div");
    root.className = "ui-screen";

    const card = document.createElement("div");
    card.className = "story-card";
    card.style.setProperty("--accent", this.preset.heroColor);

    const best = getBestScore(this.preset.id);
    const difficulty = this.preset.difficulty;

    card.innerHTML = `
      <div class="story-copy">
        <p class="story-eyebrow">${this.preset.ticker} &middot; ${this.preset.period}</p>
        <h1 class="story-title">${this.preset.title}</h1>
        <div class="story-tags">
          <span class="difficulty-badge difficulty-badge--${difficulty.toLowerCase()}">${difficulty}</span>
          ${best !== undefined ? `<span class="story-best">Best ${best.toLocaleString("en-US")}</span>` : ""}
        </div>
        <p class="story-text">${this.preset.story}</p>
        <div class="story-actions">
          <button class="ui-btn ui-btn--ghost" data-action="back">Back</button>
          <button class="ui-btn" data-action="ride">Ride it</button>
        </div>
      </div>
      <div class="story-chart">
        <svg viewBox="0 0 100 50" preserveAspectRatio="none"></svg>
        <div class="story-chart-stats"></div>
        <p class="story-source">Real daily closes</p>
      </div>
    `;

    card.querySelector('[data-action="ride"]')!.addEventListener("click", () => this.callbacks.onRide());
    card.querySelector('[data-action="back"]')!.addEventListener("click", () => this.callbacks.onBack());

    root.appendChild(card);
    this.frame.appendChild(root);
    this.root = root;

    void this.fillChart(card);
  }

  private async fillChart(card: HTMLElement): Promise<void> {
    try {
      const series = await loadPriceSeries(this.preset.dataFile);
      if (!this.root) return;
      const prices = series.data.map((d) => d.price);
      drawSparkline(card.querySelector("svg")!, prices, {
        color: this.preset.heroColor,
        height: 50,
        samples: 240,
        fill: true,
        strokeWidth: 2,
      });

      const first = prices[0];
      const last = prices[prices.length - 1];
      const high = Math.max(...prices);
      const low = Math.min(...prices);
      const stat = (label: string, value: string) =>
        `<div><span class="value">${value}</span><span class="label">${label}</span></div>`;
      card.querySelector(".story-chart-stats")!.innerHTML = [
        stat("Trading days", String(prices.length)),
        stat("High", formatPrice(high, series.currency)),
        stat("Low", formatPrice(low, series.currency)),
        stat("Start → end", formatPct(last / first - 1)),
      ].join("");
      if (series.source) card.querySelector(".story-source")!.textContent = series.source;
    } catch {
      // The chart is decoration; the card still works without it.
    }
  }

  destroy(): void {
    this.root?.remove();
    this.root = null;
  }
}
