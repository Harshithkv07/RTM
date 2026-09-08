import { PRESETS } from "../data/presets";
import { getFeaturedId } from "../lib/featured";
import { getBestScoreForPreset } from "../lib/storage";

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
    root.className = "ui-screen";

    const settingsBtn = document.createElement("button");
    settingsBtn.className = "menu-settings-btn";
    settingsBtn.textContent = "⚙";
    settingsBtn.addEventListener("click", () => this.callbacks.onOpenSettings());
    root.appendChild(settingsBtn);

    const header = document.createElement("div");
    header.className = "menu-header";
    header.innerHTML = `
      <h1 class="menu-title">Ride the Markets</h1>
      <p class="menu-subtitle">Pick a moment in market history.</p>
    `;
    root.appendChild(header);

    const featuredId = getFeaturedId(PRESETS.map((p) => p.id));

    const grid = document.createElement("div");
    grid.className = "menu-grid";

    for (const preset of PRESETS) {
      const tile = document.createElement("div");
      tile.className = "preset-tile";
      tile.style.setProperty("--accent", preset.heroColor);

      const best = getBestScoreForPreset(preset.id);
      const isFeatured = preset.id === featuredId;
      if (isFeatured) tile.classList.add("is-featured");

      tile.innerHTML = `
        ${isFeatured ? `<span class="preset-tile-featured">Featured &middot; 1.5x</span>` : ""}
        ${best !== undefined ? `<span class="preset-tile-best">BEST ${best}</span>` : ""}
        <h2 class="preset-tile-title">${preset.title}</h2>
        <p class="preset-tile-meta">${preset.ticker} &middot; ${preset.period}</p>
        <svg class="preset-tile-curve" viewBox="0 0 100 30" preserveAspectRatio="none"></svg>
      `;

      tile.addEventListener("click", () => this.callbacks.onSelectPreset(preset.id));
      grid.appendChild(tile);

      const svg = tile.querySelector<SVGSVGElement>("svg");
      if (svg) void this.loadPreviewCurve(preset.dataFile, svg);
    }

    const garageBtn = document.createElement("button");
    garageBtn.className = "menu-garage-btn";
    garageBtn.innerHTML = `<span>Garage</span><span class="menu-garage-hint">Pick your ride</span>`;
    garageBtn.addEventListener("click", () => this.callbacks.onOpenGarage());
    grid.appendChild(garageBtn);

    root.appendChild(grid);
    this.frame.appendChild(root);
    this.root = root;
  }

  private async loadPreviewCurve(dataFile: string, svg: SVGSVGElement): Promise<void> {
    try {
      const res = await fetch(dataFile);
      const json = (await res.json()) as { data: { price: number }[] };
      const prices = json.data.map((d) => d.price);

      const sampleCount = 40;
      const step = Math.max(1, Math.floor(prices.length / sampleCount));
      const sampled = prices.filter((_, i) => i % step === 0);

      const min = Math.min(...sampled);
      const max = Math.max(...sampled);
      const range = max - min || 1;

      const points = sampled
        .map((p, i) => {
          const x = (i / (sampled.length - 1)) * 100;
          const y = 28 - ((p - min) / range) * 26;
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(" ");

      const polyline = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
      polyline.setAttribute("points", points);
      polyline.setAttribute("fill", "none");
      polyline.setAttribute("stroke", "#ffffff");
      polyline.setAttribute("stroke-width", "1.5");
      polyline.setAttribute("stroke-linecap", "round");
      polyline.setAttribute("stroke-linejoin", "round");
      svg.appendChild(polyline);
    } catch {
      // Preview curve is a nice-to-have; fail silently and leave the tile without one.
    }
  }

  destroy(): void {
    this.root?.remove();
    this.root = null;
  }
}
