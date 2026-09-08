import Phaser from "phaser";
import { TUNING } from "../config/tuning";
import { TEST_TRACK_SEGMENTS, GROUND_Y } from "../config/testTrack";
import { Bike } from "../systems/Bike";
import { buildTerrainFromSegments } from "../systems/TerrainBuilder";
import { TerrainGenerator, type TerrainPoint } from "../systems/TerrainGenerator";
import { PRESETS, resolveTerrainParams, type Preset } from "../data/presets";

const WORLD_BOUNDS = { x: -200, y: -2000, width: 5800, height: 4000 };
const PRESET_WORLD_WIDTH = 6000;
const PRESET_WORLD_HEIGHT = 900;

interface PriceDataFile {
  data: { price: number }[];
}

export class PlayScene extends Phaser.Scene {
  private bike!: Bike;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keys!: {
    w: Phaser.Input.Keyboard.Key;
    a: Phaser.Input.Keyboard.Key;
    s: Phaser.Input.Keyboard.Key;
    d: Phaser.Input.Keyboard.Key;
  };
  private crashed = false;
  private lastDirection = 1;
  private readonly followTarget = { x: 0, y: 0 };
  private preset: Preset | undefined;

  constructor() {
    super("PlayScene");
  }

  init(): void {
    const presetId = new URLSearchParams(window.location.search).get("preset");
    this.preset = presetId ? PRESETS.find((p) => p.id === presetId) : undefined;
  }

  preload(): void {
    if (this.preset) {
      this.load.json("presetData", this.preset.dataFile);
    }
  }

  create(): void {
    const bounds = this.preset
      ? { x: -200, y: -2000, width: PRESET_WORLD_WIDTH + 400, height: 4000 }
      : WORLD_BOUNDS;

    this.matter.world.setBounds(bounds.x, bounds.y, bounds.width, bounds.height);
    this.matter.world.setGravity(0, TUNING.WORLD.GRAVITY_Y);

    const spawn = this.preset ? this.buildPresetTerrain(this.preset) : this.buildTestTrackTerrain();

    this.bike = new Bike(this, spawn.x, spawn.y);

    this.cursors = this.input.keyboard!.createCursorKeys();
    const rawKeys = this.input.keyboard!.addKeys("W,A,S,D") as Record<
      "W" | "A" | "S" | "D",
      Phaser.Input.Keyboard.Key
    >;
    this.keys = { w: rawKeys.W, a: rawKeys.A, s: rawKeys.S, d: rawKeys.D };

    this.cameras.main.setBounds(bounds.x, bounds.y, bounds.width, bounds.height);
    this.cameras.main.startFollow(this.followTarget, true, 0.1, 0.08);

    this.matter.world.on("collisionstart", (event: Phaser.Physics.Matter.Events.CollisionStartEvent) => {
      for (const pair of event.pairs) {
        const labels = [pair.bodyA.label, pair.bodyB.label];
        if (labels.includes("head") && labels.includes("ground")) {
          this.triggerCrash();
        }
      }
    });
  }

  private buildTestTrackTerrain(): TerrainPoint {
    buildTerrainFromSegments(this.matter, TEST_TRACK_SEGMENTS);
    return { x: 150, y: GROUND_Y - 80 };
  }

  private buildPresetTerrain(preset: Preset): TerrainPoint {
    const file = this.cache.json.get("presetData") as PriceDataFile;
    const prices = file.data.map((p) => p.price);
    const params = resolveTerrainParams(preset);
    const points = new TerrainGenerator().generate(prices, params, PRESET_WORLD_WIDTH, PRESET_WORLD_HEIGHT);

    buildTerrainFromSegments(this.matter, [points]);

    return { x: points[0].x + 60, y: points[0].y - 80 };
  }

  update(): void {
    if (!this.crashed) {
      if (this.cursors.right?.isDown || this.keys.d.isDown) this.bike.gas();
      if (this.cursors.left?.isDown || this.keys.a.isDown) this.bike.reverse();
      if (this.cursors.up?.isDown || this.keys.w.isDown) this.bike.leanBack();
      if (this.cursors.down?.isDown || this.keys.s.isDown) this.bike.leanForward();

      this.bike.clampWheelSpeed();

      if (this.bike.chassis.position.y > TUNING.WORLD.DEATH_Y) {
        this.triggerCrash();
      }
    }

    const vx = this.bike.chassis.velocity.x;
    if (vx > 5) this.lastDirection = 1;
    else if (vx < -5) this.lastDirection = -1;

    this.followTarget.x = this.bike.chassis.position.x;
    this.followTarget.y = this.bike.chassis.position.y;
    this.cameras.main.setFollowOffset(-this.lastDirection * TUNING.WORLD.CAMERA_LOOKAHEAD, 0);
  }

  private triggerCrash(): void {
    if (this.crashed) return;
    this.crashed = true;
    this.time.delayedCall(TUNING.WORLD.RESPAWN_DELAY_MS, () => {
      this.bike.respawn();
      this.crashed = false;
    });
  }
}
