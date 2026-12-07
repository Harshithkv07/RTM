import { PRESETS } from "../data/presets";
import { getFeaturedId } from "../lib/featured";
import { getBestScore } from "../lib/storage";
import { drawSparkline, formatPct, loadPriceSeries } from "./chartPreview";

export interface MenuCallbacks {
  onSelectPreset: (presetId: string) => void;
  onOpenSettings: () => void;
  onOpenGarage: () => void;
}

export class MenuUI {
  private readonly frame: HTMLElement;
  private readonly callbacks: MenuCallbacks;
  private root: HTMLElement | null = null;

  constructor(frame: HTMLElement, callbacks: MenuCallbacks) {
    this.frame = frame;
    this.callbacks = callbacks;
  }

  mount(): void {
    const root = document.createElement("div");
    root.className = "ui-screen menu-screen";

    const header = document.createElement("div");
    header.className = "menu-header";
    header.innerHTML = `
      <div>
        <h1 class="menu-title">Ride the Markets</h1>
        <p class="menu-subtitle">Real charts. Real crashes. Pick a moment in market history and ride it.</p>
      </div>
      <div class="menu-header-actions">
        <button class="menu-garage-btn" data-action="garage">Garage</button>
        <button class="menu-settings-btn" data-action="settings" aria-label="Settings">&#9881;</button>
      </div>
    `;
    header.querySelector('[data-action="garage"]')!.addEventListener("click", () => this.callbacks.onOpenGarage());
    header
      .querySelector('[data-action="settings"]')!
      .addEventListener("click", () => this.callbacks.onOpenSettings());
    root.appendChild(header);

    const featuredId = getFeaturedId(PRESETS.map((p) => p.id));

    const grid = document.createElement("div");
    grid.className = "menu-grid";

    for (const preset of PRESETS) {
      const tile = document.createElement("div");
      tile.className = "preset-tile";
      tile.style.setProperty("--accent", preset.heroColor);

      const best = getBestScore(preset.id);
      const isFeatured = preset.id === featuredId;
      if (isFeatured) tile.classList.add("is-featured");

      tile.innerHTML = `
        <div class="preset-tile-top">
          <span class="difficulty-badge difficulty-badge--${preset.difficulty.toLowerCase()}">${preset.difficulty}</span>
          ${isFeatured ? `<span class="preset-tile-featured">Featured &middot; 1.5x</span>` : ""}
          <span class="preset-tile-change"></span>
        </div>
        <h2 class="preset-tile-title">${preset.title}</h2>
        <p class="preset-tile-meta">${preset.ticker} &middot; ${preset.period}</p>
        <svg class="preset-tile-curve" viewBox="0 0 100 30" preserveAspectRatio="none"></svg>
        <p class="preset-tile-best">${best !== undefined ? `Best ${best.toLocaleString("en-US")}` : "Not ridden yet"}</p>
      `;

      tile.addEventListener("click", () => this.callbacks.onSelectPreset(preset.id));
      grid.appendChild(tile);

      void this.fillTile(tile, preset.dataFile);
    }

    root.appendChild(grid);
    this.frame.appendChild(root);
    this.root = root;
  }

  private async fillTile(tile: HTMLElement, dataFile: string): Promise<void> {
    try {
      const series = await loadPriceSeries(dataFile);
      if (!this.root) return;
      const prices = series.data.map((d) => d.price);
      drawSparkline(tile.querySelector("svg")!, prices, { color: "#ffffff", height: 30, samples: 60, fill: true });

      const change = prices[prices.length - 1] / prices[0] - 1;
      const el = tile.querySelector<HTMLElement>(".preset-tile-change")!;
      el.textContent = formatPct(change);
      el.classList.add(change >= 0 ? "is-up" : "is-down");
    } catch {
      // Preview curve is a nice-to-have; fail silently and leave the tile without one.
    }
  }

  destroy(): void {
    this.root?.remove();
    this.root = null;
  }
}
