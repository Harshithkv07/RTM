export class HUD {
  private readonly frame: HTMLElement;
  private root: HTMLElement | null = null;
  private speedValueEl!: HTMLElement;
  private distanceValueEl!: HTMLElement;
  private progressFillEl!: HTMLElement;

  constructor(frame: HTMLElement) {
    this.frame = frame;
  }

  mount(): void {
    const root = document.createElement("div");
    root.className = "ui-screen hud";
    root.innerHTML = `
      <div class="hud-speed"><span class="value">0</span><span class="label">km/h</span></div>
      <div class="hud-distance"><span class="value">0%</span><span class="label">distance</span></div>
      <div class="hud-progress-track"><div class="hud-progress-fill"></div></div>
    `;
    this.frame.appendChild(root);
    this.root = root;

    this.speedValueEl = root.querySelector(".hud-speed .value")!;
    this.distanceValueEl = root.querySelector(".hud-distance .value")!;
    this.progressFillEl = root.querySelector(".hud-progress-fill")!;
  }

  update(speedKmh: number, distancePct: number): void {
    this.speedValueEl.textContent = Math.round(speedKmh).toString();
    this.distanceValueEl.textContent = `${Math.round(Math.min(1, distancePct) * 100)}%`;
    this.progressFillEl.style.width = `${Math.min(100, distancePct * 100)}%`;
  }

  destroy(): void {
    this.root?.remove();
    this.root = null;
  }
}
