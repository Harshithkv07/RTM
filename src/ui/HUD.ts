import { TUNING } from "../config/tuning";
import type { TrickAward } from "../systems/Tricks";
import { drawSparkline, formatPct, formatPrice } from "./chartPreview";

export interface HUDSetup {
  ticker: string;
  period: string;
  currency: string;
  accent: string;
  /** Full price series, for the minimap. Empty for the test track. */
  prices: number[];
  coinsTotal: number;
  onPause: () => void;
}

export interface HUDFrame {
  score: number;
  /** Price and date under the bike, or null off a real chart. */
  price: number | null;
  dateLabel: string;
  /** Change from the map's first close to the price under the bike. */
  change: number;
  coins: number;
  elapsedMs: number;
  progress: number;
  multiplier: number;
}

const MAX_POPUPS = 4;

function formatTime(ms: number): string {
  const total = Math.max(0, ms) / 1000;
  const minutes = Math.floor(total / 60);
  const seconds = total - minutes * 60;
  return `${minutes}:${seconds.toFixed(1).padStart(4, "0")}`;
}

/**
 * In-ride overlay, in the reference's arrangement: who/what/score top-left,
 * the clock top-centre, a minimap of the whole chart top-right with a dot for
 * where you are on it, and trick call-outs in the middle of the screen.
 *
 * `update` runs every frame, so it only touches the DOM when a value changes.
 */
export class HUD {
  private readonly frame: HTMLElement;
  private readonly setup: HUDSetup;
  private root: HTMLElement | null = null;
  private scoreEl!: HTMLElement;
  private priceEl!: HTMLElement;
  private dateEl!: HTMLElement;
  private coinsEl!: HTMLElement;
  private timeEl!: HTMLElement;
  private streakEl!: HTMLElement;
  private mapDot!: HTMLElement;
  private mapShade!: HTMLElement;
  private popupsEl!: HTMLElement;
  private gasPedal!: HTMLElement;
  private brakePedal!: HTMLElement;
  private readonly last = new Map<string, string>();

  constructor(frame: HTMLElement, setup: HUDSetup) {
    this.frame = frame;
    this.setup = setup;
  }

  mount(): void {
    const root = document.createElement("div");
    root.className = "ui-screen hud";
    root.style.setProperty("--accent", this.setup.accent);
    root.innerHTML = `
      <div class="hud-panel hud-left">
        <p class="hud-ticker">${this.setup.ticker} &middot; ${this.setup.period}</p>
        <p class="hud-score"><span class="value">0</span><span class="unit">pts</span></p>
        <p class="hud-price"><span class="price"></span></p>
        <p class="hud-date"></p>
        <p class="hud-coins"><span class="coin-icon">$</span><span class="value">0/${this.setup.coinsTotal}</span></p>
      </div>
      <div class="hud-center">
        <p class="hud-time">0:00.0</p>
        <p class="hud-streak" hidden></p>
      </div>
      <button class="hud-pause-btn" data-action="pause" aria-label="Pause">&#10073;&#10073;</button>
      <div class="hud-panel hud-map">
        <svg viewBox="0 0 100 34" preserveAspectRatio="none"></svg>
        <div class="hud-map-shade"></div>
        <div class="hud-map-dot"></div>
      </div>
      <div class="hud-popups"></div>
      <div class="hud-pedal hud-pedal--brake"><span>Brake</span></div>
      <div class="hud-pedal hud-pedal--gas"><span>Gas</span></div>
    `;
    root.querySelector('[data-action="pause"]')!.addEventListener("click", () => this.setup.onPause());
    this.frame.appendChild(root);
    this.root = root;

    this.scoreEl = root.querySelector(".hud-score .value")!;
    this.priceEl = root.querySelector(".hud-price")!;
    this.dateEl = root.querySelector(".hud-date")!;
    this.coinsEl = root.querySelector(".hud-coins .value")!;
    this.timeEl = root.querySelector(".hud-time")!;
    this.streakEl = root.querySelector(".hud-streak")!;
    this.mapDot = root.querySelector(".hud-map-dot")!;
    this.mapShade = root.querySelector(".hud-map-shade")!;
    this.popupsEl = root.querySelector(".hud-popups")!;
    this.gasPedal = root.querySelector(".hud-pedal--gas")!;
    this.brakePedal = root.querySelector(".hud-pedal--brake")!;

    if (this.setup.prices.length > 1) {
      drawSparkline(root.querySelector(".hud-map svg")!, this.setup.prices, {
        color: this.setup.accent,
        height: 34,
        samples: 160,
        fill: true,
      });
    } else {
      root.querySelector(".hud-map")!.remove();
    }
  }

  update(f: HUDFrame): void {
    this.set("score", this.scoreEl, Math.round(f.score).toLocaleString("en-US"));
    this.set("coins", this.coinsEl, `${f.coins}/${this.setup.coinsTotal}`);
    this.set("time", this.timeEl, formatTime(f.elapsedMs));

    if (f.price !== null) {
      const text = `${formatPrice(f.price, this.setup.currency)} (${formatPct(f.change)})`;
      if (this.set("price", this.priceEl, text)) {
        this.priceEl.classList.toggle("is-up", f.change >= 0);
        this.priceEl.classList.toggle("is-down", f.change < 0);
      }
      this.set("date", this.dateEl, f.dateLabel);
    }

    const streak = f.multiplier > 1 ? `x${f.multiplier} streak` : "";
    if (this.set("streak", this.streakEl, streak)) this.streakEl.hidden = streak === "";

    const pct = `${(Math.min(1, Math.max(0, f.progress)) * 100).toFixed(1)}%`;
    if (this.last.get("progress") !== pct) {
      this.last.set("progress", pct);
      this.mapDot.style.left = pct;
      this.mapShade.style.width = pct;
    }
  }

  /**
   * The on-screen pedals, as in Hill Climb Racing. They're display-only (the
   * touch input itself is Phaser's left/right screen halves, which they sit
   * over), lighting up for keyboard and touch alike.
   */
  setPedals(gas: boolean, brake: boolean): void {
    this.gasPedal.classList.toggle("is-down", gas);
    this.brakePedal.classList.toggle("is-down", brake);
  }

  /** A trick call-out in the middle of the screen: name, points, multiplier. */
  showTrick(award: TrickAward): void {
    const el = document.createElement("div");
    el.className = "hud-popup";
    el.innerHTML = `<span class="name">${award.name}</span><span class="pts">+${award.points.toLocaleString("en-US")}${
      award.multiplier > 1 ? ` <em>x${award.multiplier}</em>` : ""
    }</span>`;
    this.popupsEl.prepend(el);
    while (this.popupsEl.children.length > MAX_POPUPS) this.popupsEl.lastElementChild?.remove();
    window.setTimeout(() => el.remove(), TUNING.HUD.TRICK_POPUP_MS);
  }

  /** A short message in the popup slot — "Wiped out", "Streak lost". */
  flash(message: string, tone: "bad" | "good" = "bad"): void {
    const el = document.createElement("div");
    el.className = `hud-popup hud-popup--${tone}`;
    el.innerHTML = `<span class="name">${message}</span>`;
    this.popupsEl.prepend(el);
    window.setTimeout(() => el.remove(), TUNING.HUD.TRICK_POPUP_MS);
  }

  destroy(): void {
    this.root?.remove();
    this.root = null;
  }

  private set(key: string, el: HTMLElement, text: string): boolean {
    if (this.last.get(key) === text) return false;
    this.last.set(key, text);
    el.textContent = text;
    return true;
  }
}
