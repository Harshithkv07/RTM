import Phaser from "phaser";
import { TUNING } from "../config/tuning";
import { TerrainGenerator, type TerrainPreset } from "../systems/TerrainGenerator";

interface PricePoint {
  t: number;
  price: number;
}

interface DataFile {
  ticker: string;
  period: string;
  data: PricePoint[];
}

const DISPLAY_X = 40;
const DISPLAY_WIDTH = 1000;
const GRAPH_TOP_Y = 60;
const GRAPH_HEIGHT = 200;
const TERRAIN_TOP_Y = 320;
const TERRAIN_HEIGHT = 560;
const VOLATILITY_STEP = 0.1;

const PRESET_NAMES = ["CHILL", "STANDARD", "VOLATILE"] as const;
type PresetName = (typeof PRESET_NAMES)[number];

export class TerrainDebugScene extends Phaser.Scene {
  private generator = new TerrainGenerator();
  private prices: number[] = [];
  private ticker = "";
  private period = "";
  private presetName: PresetName = "STANDARD";
  private params!: TerrainPreset;
  private graphics!: Phaser.GameObjects.Graphics;
  private infoText!: Phaser.GameObjects.Text;

  constructor() {
    super("TerrainDebugScene");
  }

  preload(): void {
    this.load.json("sp500", "/data/gfc-2008.json");
  }

  create(): void {
    const file = this.cache.json.get("sp500") as DataFile;
    this.prices = file.data.map((p) => p.price);
    this.ticker = file.ticker;
    this.period = file.period;

    this.params = { ...TUNING.TERRAIN[this.presetName] };

    this.graphics = this.add.graphics();
    this.infoText = this.add.text(DISPLAY_X, TERRAIN_TOP_Y + TERRAIN_HEIGHT + 20, "", {
      fontFamily: "monospace",
      fontSize: "20px",
      color: "#ffffff",
      lineSpacing: 6,
    });

    this.add.text(DISPLAY_X, 20, `${this.ticker}  ${this.period}`, {
      fontFamily: "monospace",
      fontSize: "22px",
      color: "#ff6b6b",
    });

    const keyboard = this.input.keyboard!;
    keyboard.on("keydown-ONE", () => this.selectPreset("CHILL"));
    keyboard.on("keydown-TWO", () => this.selectPreset("STANDARD"));
    keyboard.on("keydown-THREE", () => this.selectPreset("VOLATILE"));
    keyboard.on("keydown-PLUS", () => this.adjustVolatility(VOLATILITY_STEP));
    keyboard.on("keydown-EQUALS", () => this.adjustVolatility(VOLATILITY_STEP));
    keyboard.on("keydown-NUMPAD_ADD", () => this.adjustVolatility(VOLATILITY_STEP));
    keyboard.on("keydown-MINUS", () => this.adjustVolatility(-VOLATILITY_STEP));
    keyboard.on("keydown-NUMPAD_SUBTRACT", () => this.adjustVolatility(-VOLATILITY_STEP));

    this.render();
  }

  private selectPreset(name: PresetName): void {
    this.presetName = name;
    this.params = { ...TUNING.TERRAIN[name] };
    this.render();
  }

  private adjustVolatility(delta: number): void {
    this.params.VOLATILITY_FACTOR = Math.max(0.2, this.params.VOLATILITY_FACTOR + delta);
    this.render();
  }

  private render(): void {
    this.graphics.clear();

    const n = this.prices.length;
    const min = Math.min(...this.prices);
    const max = Math.max(...this.prices);
    const range = max - min || 1;

    this.graphics.lineStyle(2, 0xff4040, 1);
    this.graphics.beginPath();
    this.prices.forEach((price, i) => {
      const x = DISPLAY_X + (i / (n - 1)) * DISPLAY_WIDTH;
      const normalized = (price - min) / range;
      const y = GRAPH_TOP_Y + (1 - normalized) * GRAPH_HEIGHT;
      if (i === 0) this.graphics.moveTo(x, y);
      else this.graphics.lineTo(x, y);
    });
    this.graphics.strokePath();

    const terrain = this.generator.generate(this.prices, this.params, DISPLAY_WIDTH, TERRAIN_HEIGHT);
    this.graphics.lineStyle(2, 0x40ff80, 1);
    this.graphics.beginPath();
    terrain.forEach((p, i) => {
      const x = DISPLAY_X + p.x;
      const y = TERRAIN_TOP_Y + p.y;
      if (i === 0) this.graphics.moveTo(x, y);
      else this.graphics.lineTo(x, y);
    });
    this.graphics.strokePath();

    this.infoText.setText(
      [
        `preset: ${this.presetName}  (1=CHILL 2=STANDARD 3=VOLATILE, +/- = volatility)`,
        `SMOOTH_WINDOW: ${this.params.SMOOTH_WINDOW}`,
        `VOLATILITY_FACTOR: ${this.params.VOLATILITY_FACTOR.toFixed(2)}`,
        `MAX_SLOPE_DEG: ${this.params.MAX_SLOPE_DEG}`,
        `TEXTURE_WAVELENGTH_PX: ${this.params.TEXTURE_WAVELENGTH_PX}`,
        `TEXTURE_AMP_PX: ${this.params.TEXTURE_AMP_PX}`,
      ].join("\n")
    );
  }
}
