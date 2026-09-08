import Phaser from "phaser";
import { TUNING } from "../config/tuning";
import { TEST_TRACK_SEGMENTS, GROUND_Y } from "../config/testTrack";
import { Bike } from "../systems/Bike";
import { BikeRenderer } from "../systems/BikeRenderer";
import { buildTerrainFromSegments, computeSpawn } from "../systems/TerrainBuilder";
import { drawTerrain } from "../systems/TerrainRenderer";
import { TerrainGenerator, type TerrainPoint, type TerrainPreset } from "../systems/TerrainGenerator";
import { PRESETS, resolveTerrainParams, type DifficultyName, type Preset } from "../data/presets";
import { computeScore } from "../systems/Scoring";
import { HapticPatterns, vibrate } from "../systems/Haptics";
import { addToTotals, getSelectedVehicleId, recordMapCompleted, recordScore } from "../lib/storage";
import { getVehicle } from "../data/vehicles";
import { getFeaturedId } from "../lib/featured";
import { getUIFrame } from "../ui/uiRoot";
import { HUD } from "../ui/HUD";
import { transitionToScene } from "../ui/sceneTransition";

const WORLD_BOUNDS = { x: -200, y: -2000, width: 5800, height: 4000 };

/**
 * A generated map is a full year (or era) of closes stretched over a long ride —
 * minutes rather than the ~25 seconds the original 6000px world gave.
 *
 * Height is sized against the BIKE, not against the width. Scaling height with
 * width (4500 was tried) keeps slope angles identical on paper but makes every
 * feature five times larger relative to a bike that didn't grow: descents run
 * five times longer, so the bike arrives at each crest far faster and spends
 * most of the ride launched. At this height a typical day's move is a hill the
 * bike's size and a crash day is a genuine cliff.
 */
// The one knob for ride length. Measured pace with a competent line is roughly
// 110-155 px/s depending on the map, so this is about a 2.5-3.5 minute run;
// 6000 (the original) was ~25 seconds.
const PRESET_WORLD_WIDTH = 24000;
const PRESET_WORLD_HEIGHT = 2000;
/** Below the deepest terrain plus a margin — anything past this has fallen out of the world. */
const PRESET_DEATH_Y = PRESET_WORLD_HEIGHT + 500;
const SWIPE_THRESHOLD = 40;
/** Fraction of a map that counts as finishing it, allowing for the finish-line margin. */
const COMPLETION_THRESHOLD = 0.98;
/** How often to sample the ride path for the share card. */
const PATH_SAMPLE_MS = 250;
const WHEEL_LABELS = new Set(["wheelRear", "wheelFront"]);
const TERRAIN_FILL_COLOR = 0x161b2e;
const DEFAULT_TERRAIN_EDGE_COLOR = 0x4fd1ff;

function hexToColor(hex: string): number {
  return parseInt(hex.replace("#", ""), 16);
}

interface PriceDataFile {
  data: { price: number }[];
}

interface PlaySceneData {
  presetId?: string;
  difficulty?: DifficultyName;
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
  private isRespawning = false;
  private lastDirection = 1;
  private readonly followTarget = { x: 0, y: 0 };
  private preset: Preset | undefined;
  private difficulty: DifficultyName | undefined;
  private terrainWidth = 0;
  private deathY: number = TUNING.WORLD.DEATH_Y;

  private hud!: HUD;
  private bikeRenderer!: BikeRenderer;
  private crashCount = 0;
  private airborneMs = 0;
  private groundContacts = 0;
  private offGroundMs = 0;
  private maxDistanceX = 0;
  private rideStartTime = 0;
  private finished = false;
  /** Sampled ride path, normalised 0..1, for the share card. */
  private readonly ridePath: { x: number; y: number }[] = [];
  private pathSampleAccMs = 0;

  private touchGas = false;
  private touchBrake = false;
  private readonly swipeStartY = new Map<number, number>();

  constructor() {
    super("PlayScene");
  }

  init(data: PlaySceneData): void {
    const params = new URLSearchParams(window.location.search);
    const presetId = data?.presetId ?? params.get("preset") ?? undefined;
    const difficultyParam = (data?.difficulty ?? params.get("difficulty") ?? undefined) as
      | DifficultyName
      | undefined;

    this.preset = presetId ? PRESETS.find((p) => p.id === presetId) : undefined;
    this.difficulty = this.preset ? (difficultyParam ?? this.preset.recommendedDifficulty) : undefined;

    this.crashCount = 0;
    this.airborneMs = 0;
    this.groundContacts = 0;
    this.offGroundMs = 0;
    this.maxDistanceX = 0;
    this.finished = false;
    this.isRespawning = false;
    this.lastDirection = 1;
    this.touchGas = false;
    this.touchBrake = false;
    this.swipeStartY.clear();
    this.ridePath.length = 0;
    this.pathSampleAccMs = 0;
  }

  preload(): void {
    if (this.preset) {
      this.load.json("presetData", this.preset.dataFile);
    }
  }

  create(): void {
    const generatedWorld = Boolean(this.preset);
    const bounds = generatedWorld
      ? { x: -200, y: -2000, width: PRESET_WORLD_WIDTH + 400, height: PRESET_WORLD_HEIGHT + 3000 }
      : WORLD_BOUNDS;
    this.deathY = generatedWorld ? PRESET_DEATH_Y : TUNING.WORLD.DEATH_Y;

    this.matter.world.setBounds(bounds.x, bounds.y, bounds.width, bounds.height);
    this.matter.world.setGravity(0, TUNING.WORLD.GRAVITY_Y);

    const spawn = this.preset ? this.buildPresetTerrain(this.preset) : this.buildTestTrackTerrain();

    this.bike = new Bike(this, spawn.x, spawn.y, getVehicle(getSelectedVehicleId()));
    this.bikeRenderer = new BikeRenderer(this);

    this.cursors = this.input.keyboard!.createCursorKeys();
    const rawKeys = this.input.keyboard!.addKeys("W,A,S,D") as Record<
      "W" | "A" | "S" | "D",
      Phaser.Input.Keyboard.Key
    >;
    this.keys = { w: rawKeys.W, a: rawKeys.A, s: rawKeys.S, d: rawKeys.D };

    this.cameras.main.setBounds(bounds.x, bounds.y, bounds.width, bounds.height);
    this.cameras.main.startFollow(this.followTarget, true, 0.1, 0.08);
    this.cameras.main.fadeIn(TUNING.UI.TRANSITION_MS / 2, 0, 0, 0);

    this.matter.world.on("collisionstart", (event: Phaser.Physics.Matter.Events.CollisionStartEvent) => {
      for (const pair of event.pairs) {
        const labels = [pair.bodyA.label, pair.bodyB.label];
        if (labels.includes("head") && labels.includes("ground")) {
          this.triggerCrash();
        }
        if (labels.includes("ground") && labels.some((l) => WHEEL_LABELS.has(l))) {
          const wasAirborne = this.groundContacts === 0;
          this.groundContacts++;
          if (wasAirborne && Math.abs(this.bike.chassis.velocity.y) > TUNING.UI.BIG_LANDING_VELOCITY) {
            vibrate(HapticPatterns.BIG_LANDING);
          }
        }
      }
    });

    this.matter.world.on("collisionend", (event: Phaser.Physics.Matter.Events.CollisionEndEvent) => {
      for (const pair of event.pairs) {
        const labels = [pair.bodyA.label, pair.bodyB.label];
        if (labels.includes("ground") && labels.some((l) => WHEEL_LABELS.has(l))) {
          this.groundContacts = Math.max(0, this.groundContacts - 1);
        }
      }
    });

    this.hud = new HUD(getUIFrame());
    this.hud.mount();
    this.setupTouchControls();

    this.rideStartTime = this.time.now;

    this.events.once("shutdown", () => {
      this.hud.destroy();
      this.bikeRenderer.destroy();
    });
  }

  private buildTestTrackTerrain(): TerrainPoint {
    buildTerrainFromSegments(this.matter, TEST_TRACK_SEGMENTS);
    drawTerrain(this, TEST_TRACK_SEGMENTS, {
      fillColor: TERRAIN_FILL_COLOR,
      edgeColor: DEFAULT_TERRAIN_EDGE_COLOR,
      floorY: GROUND_Y + 600,
    });
    const lastSegment = TEST_TRACK_SEGMENTS[TEST_TRACK_SEGMENTS.length - 1];
    this.terrainWidth = lastSegment[lastSegment.length - 1].x;
    return { x: 150, y: GROUND_Y - 80 };
  }

  private buildPresetTerrain(preset: Preset): TerrainPoint {
    const file = this.cache.json.get("presetData") as PriceDataFile;
    const prices = file.data.map((p) => p.price);
    const params = resolveTerrainParams(preset, this.difficulty);
    return this.buildGeneratedTerrain(prices, params, hexToColor(preset.heroColor));
  }

  /** Turns a price series into physics bodies, painted terrain, and a safe spawn. */
  private buildGeneratedTerrain(prices: number[], params: TerrainPreset, edgeColor: number): TerrainPoint {
    const points = new TerrainGenerator().generate(prices, params, PRESET_WORLD_WIDTH, PRESET_WORLD_HEIGHT);

    buildTerrainFromSegments(this.matter, [points]);
    drawTerrain(this, [points], {
      fillColor: TERRAIN_FILL_COLOR,
      edgeColor,
      floorY: PRESET_WORLD_HEIGHT + 400,
    });
    this.terrainWidth = PRESET_WORLD_WIDTH;

    return computeSpawn(points, {
      wheelbase: TUNING.BIKE.WHEELBASE,
      wheelRadius: TUNING.BIKE.WHEEL_RADIUS,
      startMargin: 40,
      clearance: 80,
    });
  }

  private setupTouchControls(): void {
    const halfWidth = this.scale.width / 2;

    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      if (pointer.x < halfWidth) this.touchBrake = true;
      else this.touchGas = true;
      this.swipeStartY.set(pointer.id, pointer.y);
    });

    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => {
      if (!pointer.isDown) return;
      const startY = this.swipeStartY.get(pointer.id);
      if (startY === undefined) return;
      const deltaY = pointer.y - startY;
      if (deltaY < -SWIPE_THRESHOLD) this.bike.leanBack();
      else if (deltaY > SWIPE_THRESHOLD) this.bike.leanForward();
    });

    this.input.on("pointerup", (pointer: Phaser.Input.Pointer) => {
      if (pointer.x < halfWidth) this.touchBrake = false;
      else this.touchGas = false;
      this.swipeStartY.delete(pointer.id);
    });
  }

  update(_time: number, delta: number): void {
    if (!this.isRespawning && !this.finished) {
      const gas = Boolean(this.cursors.right?.isDown || this.keys.d.isDown || this.touchGas);
      const brake = Boolean(this.cursors.left?.isDown || this.keys.a.isDown || this.touchBrake);

      this.offGroundMs = this.groundContacts === 0 ? this.offGroundMs + delta : 0;
      const airborne = this.offGroundMs >= TUNING.BIKE.AIRBORNE_GRACE_MS;

      // Hill Climb Racing's whole control scheme: two pedals that mean different
      // things depending on whether you're on the ground. On the ground they
      // drive and brake; in the air the SAME pedals pitch the bike — gas rotates
      // back into a flip, brake noses down to save a landing. That's what makes
      // air time expressive instead of something that just happens to you.
      if (gas) {
        this.bike.gas();
        if (airborne) this.bike.leanBack();
      }
      if (brake) {
        if (airborne) this.bike.leanForward();
        else this.bike.reverse();
      }

      // Explicit lean keys stay available on keyboard for finer control.
      if (this.cursors.up?.isDown || this.keys.w.isDown) this.bike.leanBack();
      if (this.cursors.down?.isDown || this.keys.s.isDown) this.bike.leanForward();

      this.bike.clampWheelSpeed();
      this.bike.clampChassisSpin();

      if (this.bike.chassis.position.y > this.deathY) {
        this.triggerCrash();
      }

      if (this.groundContacts === 0) {
        this.airborneMs += delta;
      }

      this.maxDistanceX = Math.max(this.maxDistanceX, this.bike.chassis.position.x);

      this.pathSampleAccMs += delta;
      if (this.pathSampleAccMs >= PATH_SAMPLE_MS && this.terrainWidth > 0) {
        this.pathSampleAccMs = 0;
        this.ridePath.push({
          x: Math.max(0, Math.min(1, this.bike.chassis.position.x / this.terrainWidth)),
          y: Math.max(0, Math.min(1, this.bike.chassis.position.y / PRESET_WORLD_HEIGHT)),
        });
      }

      if (this.terrainWidth > 0 && this.bike.chassis.position.x >= this.terrainWidth - TUNING.HUD.FINISH_LINE_MARGIN) {
        this.finishRide();
      }
    }

    const vx = this.bike.chassis.velocity.x;
    if (vx > 5) this.lastDirection = 1;
    else if (vx < -5) this.lastDirection = -1;

    this.followTarget.x = this.bike.chassis.position.x;
    this.followTarget.y = this.bike.chassis.position.y;
    this.cameras.main.setFollowOffset(-this.lastDirection * TUNING.WORLD.CAMERA_LOOKAHEAD, 0);

    const speedKmh = Math.abs(vx) * TUNING.HUD.SPEED_DISPLAY_SCALE;
    const distancePct = this.terrainWidth > 0 ? this.maxDistanceX / this.terrainWidth : 0;
    this.hud.update(speedKmh, distancePct);

    this.bikeRenderer.draw(this.bike);
  }

  private triggerCrash(): void {
    if (this.isRespawning || this.finished) return;
    this.isRespawning = true;
    this.crashCount++;
    vibrate(HapticPatterns.CRASH);

    if (this.crashCount >= TUNING.SCORING.CRASHES_BEFORE_WIPEOUT) {
      this.finishRide();
      return;
    }

    this.time.delayedCall(TUNING.WORLD.RESPAWN_DELAY_MS, () => {
      this.bike.respawn();
      this.isRespawning = false;
    });
  }

  private finishRide(): void {
    if (this.finished) return;
    this.finished = true;

    const distancePct = this.terrainWidth > 0 ? Math.min(1, this.maxDistanceX / this.terrainWidth) : 0;
    const timeMs = this.time.now - this.rideStartTime;
    const featured = Boolean(this.preset && this.preset.id === getFeaturedId(PRESETS.map((p) => p.id)));
    const score = computeScore({ distancePct, airTimeMs: this.airborneMs, crashes: this.crashCount, featured });

    const isNewBest =
      this.preset && this.difficulty ? recordScore(this.preset.id, this.difficulty, score) : false;
    addToTotals(this.maxDistanceX, this.crashCount);

    // "Completed" means ridden to the end, not merely attempted — this is what
    // unlocks vehicles, so wiping out three times shouldn't count.
    if (this.preset && distancePct >= COMPLETION_THRESHOLD) {
      recordMapCompleted(this.preset.id);
    }

    transitionToScene(this, "ResultsScene", {
      presetId: this.preset?.id,
      difficulty: this.difficulty,
      score,
      isNewBest,
      ridePath: this.ridePath.slice(),
      vehicleName: this.bike.vehicle.name,
      distancePct,
      timeMs,
      crashes: this.crashCount,
    });
  }
}
