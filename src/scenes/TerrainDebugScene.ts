import Phaser from "phaser";
import { TUNING } from "../config/tuning";
import { PRESETS, resolveTerrainParams } from "../data/presets";
import { TerrainGenerator } from "../systems/TerrainGenerator";
import { rateTerrain } from "../systems/TerrainQuery";

interface DataFile {
  ticker: string;
  period: string;
  data: { t: number; price: number }[];
}

const DISPLAY_X = 60;
const DISPLAY_WIDTH = 1800;
const GRAPH_TOP_Y = 110;
const GRAPH_HEIGHT = 260;
const TERRAIN_TOP_Y = 440;
const TERRAIN_HEIGHT = 460;

/**
 * Dev view (?debug=terrain): each map's raw closes above the terrain the game
 * builds from them, at true aspect, with the numbers the difficulty label is
 * read from. Keys 1-9 and 0 pick a map.
 */
export class TerrainDebugScene extends Phaser.Scene {
  private index = 0;
  private graphics!: Phaser.GameObjects.Graphics;
  private title!: Phaser.GameObjects.Text;
  private info!: Phaser.GameObjects.Text;

  constructor() {
    super("TerrainDebugScene");
  }

  preload(): void {
    for (const p of PRESETS) this.load.json(p.id, p.dataFile);
  }

  create(): void {
    this.graphics = this.add.graphics();
    const mono = { fontFamily: "monospace", color: "#ffffff" };
    this.title = this.add.text(DISPLAY_X, 40, "", { ...mono, fontSize: "30px", color: "#ff6b6b" });
    this.info = this.add.text(DISPLAY_X, TERRAIN_TOP_Y + TERRAIN_HEIGHT + 40, "", {
      ...mono,
      fontSize: "22px",
      lineSpacing: 8,
    });

    const keys = ["ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN", "EIGHT", "NINE", "ZERO"];
    keys.forEach((key, i) => this.input.keyboard!.on(`keydown-${key}`, () => this.show(i)));
    this.show(0);
  }

  private show(index: number): void {
    if (index >= PRESETS.length) return;
    this.index = index;
    const preset = PRESETS[index];
    const file = this.cache.json.get(preset.id) as DataFile;
    const prices = file.data.map((d) => d.price);
    const g = this.graphics;
    g.clear();

    const min = Math.min(...prices);
    const range = Math.max(...prices) - min || 1;
    g.lineStyle(2, 0xff4040, 1);
    g.beginPath();
    prices.forEach((price, i) => {
      const x = DISPLAY_X + (i / (prices.length - 1)) * DISPLAY_WIDTH;
      const y = GRAPH_TOP_Y + (1 - (price - min) / range) * GRAPH_HEIGHT;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    });
    g.strokePath();

    const params = resolveTerrainParams(preset);
    const { points, height } = new TerrainGenerator().generate(prices, params, TUNING.WORLD.MAP_WIDTH);
    // Same scale on both axes, so the slopes on screen are the slopes the bike meets.
    const scale = Math.min(DISPLAY_WIDTH / TUNING.WORLD.MAP_WIDTH, TERRAIN_HEIGHT / height);
    g.lineStyle(2, 0x40ff80, 1);
    g.beginPath();
    points.forEach((p, i) => {
      const x = DISPLAY_X + p.x * scale;
      const y = TERRAIN_TOP_Y + p.y * scale;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    });
    g.strokePath();

    const rating = rateTerrain(points, params.MAX_CLIMB_DEG);
    this.title.setText(`${this.index + 1}/${PRESETS.length}  ${preset.title} — ${file.ticker} ${file.period}`);
    this.info.setText(
      [
        `closes: ${prices.length}   fitted height: ${height.toFixed(0)}px   width: ${TUNING.WORLD.MAP_WIDTH}px`,
        `climbs at cap: ${rating.capClimbPct.toFixed(1)}%   steep drops: ${rating.steepDropPct.toFixed(1)}%   ` +
          `score: ${rating.score.toFixed(1)}   measured: ${rating.difficulty}   labelled: ${preset.difficulty}`,
        `keys 1-9, 0: pick a map   (red: raw closes   green: terrain, true aspect)`,
      ].join("\n")
    );
  }
}
