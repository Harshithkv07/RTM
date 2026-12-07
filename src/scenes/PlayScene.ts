import Phaser from "phaser";
import { TUNING } from "../config/tuning";
import { TEST_TRACK_SEGMENTS, GROUND_Y } from "../config/testTrack";
import { Bike } from "../systems/Bike";
import { BikeRenderer } from "../systems/BikeRenderer";
import { buildTerrainFromSegments, computeSpawn, spawnAt } from "../systems/TerrainBuilder";
import { drawDateMarkers, drawFlag, drawSkyline, drawTerrain, type DateMarker } from "../systems/TerrainRenderer";
import { TerrainGenerator, type TerrainPoint } from "../systems/TerrainGenerator";
import { dayLabel, groundYAt, monthLabel, monthStartIndices, valueAt } from "../systems/TerrainQuery";
import { placeCoins, type CoinPlacement } from "../systems/Coins";
import { TrickTracker } from "../systems/Tricks";
import { PRESETS, resolveTerrainParams, type Preset } from "../data/presets";
import { computeScore } from "../systems/Scoring";
import { HapticPatterns, vibrate } from "../systems/Haptics";
import { addToTotals, getSelectedVehicleId, recordMapCompleted, recordScore } from "../lib/storage";
import { getVehicle } from "../data/vehicles";
import { getFeaturedId } from "../lib/featured";
import { getUIFrame } from "../ui/uiRoot";
import { HUD } from "../ui/HUD";
import { PauseUI } from "../ui/PauseUI";
import { formatPrice, type PriceSeries } from "../ui/chartPreview";
import { transitionToScene } from "../ui/sceneTransition";

const WORLD_BOUNDS = { x: -200, y: -2000, width: 5800, height: 4000 };

const MAP_WIDTH = TUNING.WORLD.MAP_WIDTH;
/**
 * Flat ground before the first close. Charts rarely open level, and a bike
 * dropped onto a slope at x=0 just rolls backwards off the start.
 */
const RUN_IN_PX = 520;
/** How far below the chart's low the bike has to fall to count as out of the world. */
const DEATH_MARGIN = 500;
const SWIPE_THRESHOLD = 40;
/** Fraction of a map that counts as finishing it, allowing for the finish-line margin. */
const COMPLETION_THRESHOLD = 0.98;
/** How often to sample the ride path for the share card. */
const PATH_SAMPLE_MS = 250;
const WHEEL_LABELS = new Set(["wheelRear", "wheelFront"]);
const TERRAIN_FILL_COLOR = 0x121626;
const DEFAULT_TERRAIN_EDGE_COLOR = 0x4fd1ff;
const SKY_COLOR = "#0d0f16";
/** Past this tilt the rider is going over, so a head below the ground line is a real head-plant. */
const HEAD_PLANT_MIN_TILT_RAD = 1.0;
/** A checkpoint is only taken where the bike is clearly riding, not mid-tumble. */
const CHECKPOINT_MAX_TILT_RAD = 0.45;
/** Respawn this far behind the last checkpoint, so the bike isn't dropped onto the lip that threw it. */
const CHECKPOINT_BACKOFF_PX = 120;
const COIN_TEXTURE = "coin";
const COIN_RADIUS = 20;

function dataKey(preset: Preset): string {
  return `map-data:${preset.id}`;
}

function hexToColor(hex: string): number {
  return parseInt(hex.replace("#", ""), 16);
}

interface PlaySceneData {
  presetId?: string;
}

interface LiveCoin {
  placement: CoinPlacement;
  image: Phaser.GameObjects.Image;
  collected: boolean;
}

export class PlayScene extends Phaser.Scene {
  private bike!: Bike;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keys!: {
    w: Phaser.Input.Keyboard.Key;
    a: Phaser.Input.Keyboard.Key;
    s: Phaser.Input.Keyboard.Key;
    d: Phaser.Input.Keyboard.Key;
    space: Phaser.Input.Keyboard.Key;
  };
  private isRespawning = false;
  private lastDirection = 1;
  private readonly followTarget = { x: 0, y: 0 };
  private preset: Preset | undefined;
  private series: PriceSeries | undefined;
  private prices: number[] = [];
  /** What the bike actually rides: the chart plus the run-in. */
  private groundPoints: TerrainPoint[] = [];
  private startX = 0;
  private terrainWidth = 0;
  private terrainHeight = 0;
  private deathY: number = TUNING.WORLD.DEATH_Y;
  private featured = false;

  private hud!: HUD;
  private pauseUI: PauseUI | null = null;
  private bikeRenderer!: BikeRenderer;
  private tricks!: TrickTracker;
  private coins: LiveCoin[] = [];
  private coinsCollected = 0;
  private crashCount = 0;
  private readonly wheelContacts = { wheelRear: 0, wheelFront: 0 };
  private offGroundMs = 0;
  private maxDistanceX = 0;
  private checkpointX = 0;
  private rideStartTime = 0;
  private finished = false;
  /** Sampled ride path, normalised 0..1, for the share card. */
  private readonly ridePath: { x: number; y: number }[] = [];
  private pathSampleAccMs = 0;

  private touchGas = false;
  private touchBrake = false;
  private touchJump = false;
  private jumpReadyAt = 0;
  private readonly swipeStartY = new Map<number, number>();

  constructor() {
    super("PlayScene");
  }

  init(data: PlaySceneData): void {
    const params = new URLSearchParams(window.location.search);
    const presetId = data?.presetId ?? params.get("preset") ?? undefined;
    this.preset = presetId ? PRESETS.find((p) => p.id === presetId) : undefined;

    this.series = undefined;
    this.prices = [];
    this.groundPoints = [];
    this.coins = [];
    this.coinsCollected = 0;
    this.crashCount = 0;
    this.wheelContacts.wheelRear = 0;
    this.wheelContacts.wheelFront = 0;
    this.offGroundMs = 0;
    this.maxDistanceX = 0;
    this.checkpointX = 0;
    this.finished = false;
    this.isRespawning = false;
    this.lastDirection = 1;
    this.touchGas = false;
    this.touchBrake = false;
    this.touchJump = false;
    this.jumpReadyAt = 0;
    this.swipeStartY.clear();
    this.ridePath.length = 0;
    this.pathSampleAccMs = 0;
  }

  preload(): void {
    // Keyed per map: Phaser's loader skips a key that's already cached, so one
    // shared key would hand the second map of a session the first map's data.
    if (this.preset && !this.cache.json.exists(dataKey(this.preset))) {
      this.load.json(dataKey(this.preset), this.preset.dataFile);
    }
  }

  create(): void {
    this.cameras.main.setBackgroundColor(SKY_COLOR);
    this.tricks = new TrickTracker();
    this.featured = Boolean(this.preset && this.preset.id === getFeaturedId(PRESETS.map((p) => p.id)));

    const spawn = this.preset ? this.buildPresetTerrain(this.preset) : this.buildTestTrackTerrain();

    const bounds = this.preset
      ? { x: -RUN_IN_PX - 200, y: -2000, width: MAP_WIDTH + RUN_IN_PX + 600, height: this.terrainHeight + 3000 }
      : WORLD_BOUNDS;
    this.deathY = this.preset ? this.terrainHeight + DEATH_MARGIN : TUNING.WORLD.DEATH_Y;
    this.matter.world.setBounds(bounds.x, bounds.y, bounds.width, bounds.height);
    this.matter.world.setGravity(0, TUNING.WORLD.GRAVITY_Y);

    this.bike = new Bike(this, spawn.x, spawn.y, getVehicle(getSelectedVehicleId()));
    this.bikeRenderer = new BikeRenderer(this);
    this.checkpointX = spawn.x;
    this.startX = spawn.x;

    this.cursors = this.input.keyboard!.createCursorKeys();
    const rawKeys = this.input.keyboard!.addKeys("W,A,S,D,SPACE") as Record<
      "W" | "A" | "S" | "D" | "SPACE",
      Phaser.Input.Keyboard.Key
    >;
    this.keys = { w: rawKeys.W, a: rawKeys.A, s: rawKeys.S, d: rawKeys.D, space: rawKeys.SPACE };

    this.cameras.main.setBounds(bounds.x, bounds.y, bounds.width, bounds.height);
    this.followTarget.x = spawn.x;
    this.followTarget.y = spawn.y;
    this.cameras.main.startFollow(this.followTarget, true, 0.1, 0.08);
    this.cameras.main.fadeIn(TUNING.UI.TRANSITION_MS / 2, 0, 0, 0);

    this.matter.world.on("collisionstart", (event: Phaser.Physics.Matter.Events.CollisionStartEvent) => {
      for (const pair of event.pairs) {
        const labels = [pair.bodyA.label, pair.bodyB.label];
        if (!labels.includes("ground")) continue;
        // The frame touching dirt is a wipeout: upright, it rides ~80px clear.
        if (labels.includes("chassis")) this.triggerCrash();

        const wheel = labels.find((l) => WHEEL_LABELS.has(l)) as keyof PlayScene["wheelContacts"] | undefined;
        if (wheel) {
          const wasAirborne = this.wheelContacts.wheelRear + this.wheelContacts.wheelFront === 0;
          this.wheelContacts[wheel]++;
          if (wasAirborne && Math.abs(this.bike.chassis.velocity.y) > TUNING.UI.BIG_LANDING_VELOCITY) {
            vibrate(HapticPatterns.BIG_LANDING);
          }
        }
      }
    });

    this.matter.world.on("collisionend", (event: Phaser.Physics.Matter.Events.CollisionEndEvent) => {
      for (const pair of event.pairs) {
        const labels = [pair.bodyA.label, pair.bodyB.label];
        if (!labels.includes("ground")) continue;
        const wheel = labels.find((l) => WHEEL_LABELS.has(l)) as keyof PlayScene["wheelContacts"] | undefined;
        if (wheel) this.wheelContacts[wheel] = Math.max(0, this.wheelContacts[wheel] - 1);
      }
    });

    this.hud = new HUD(getUIFrame(), {
      ticker: this.preset?.ticker ?? "TEST",
      period: this.preset?.period ?? "Test track",
      currency: this.series?.currency ?? "USD",
      accent: this.preset?.heroColor ?? "#4fd1ff",
      prices: this.prices,
      coinsTotal: this.coins.length,
      onPause: () => this.openPause(),
    });
    this.hud.mount();
    this.setupTouchControls();

    this.rideStartTime = this.time.now;

    this.events.once("shutdown", () => {
      this.hud.destroy();
      this.pauseUI?.destroy();
      this.pauseUI = null;
      this.bikeRenderer.destroy();
    });
  }

  /**
   * `scene.pause()` freezes Update AND Matter's world step together (the
   * physics plugin is tied to the scene's own pause state), and the scene's
   * own Clock stops too — so the HUD timer and any pending respawn
   * `delayedCall` correctly hold rather than needing separate bookkeeping.
   */
  private openPause(): void {
    if (this.pauseUI) return;
    this.scene.pause();
    this.pauseUI = new PauseUI(getUIFrame(), {
      onResume: () => this.closePause(),
      onQuit: () => this.quitToMenu(),
    });
    this.pauseUI.mount();
  }

  private closePause(): void {
    this.pauseUI?.destroy();
    this.pauseUI = null;
    this.scene.resume();
  }

  private quitToMenu(): void {
    this.pauseUI?.destroy();
    this.pauseUI = null;
    // Resume first: transitionToScene's fade relies on this scene's own Clock
    // for its delayedCall, which is frozen while the scene is paused.
    this.scene.resume();
    transitionToScene(this, "MenuScene");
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
    this.terrainHeight = GROUND_Y;
    return { x: 150, y: GROUND_Y - 80 };
  }

  /** Turns the map's real closes into ground, scenery, coins and a safe spawn. */
  private buildPresetTerrain(preset: Preset): TerrainPoint {
    const series = this.cache.json.get(dataKey(preset)) as PriceSeries;
    this.series = series;
    this.prices = series.data.map((p) => p.price);
    const edgeColor = hexToColor(preset.heroColor);

    const { points, height } = new TerrainGenerator().generate(
      this.prices,
      resolveTerrainParams(preset),
      MAP_WIDTH
    );
    this.terrainWidth = MAP_WIDTH;
    this.terrainHeight = height;

    // The ridden ground is the chart plus a level run-in; everything measured
    // against the chart (progress, price, coins) still uses `points` from x=0.
    const ground = [{ x: -RUN_IN_PX, y: points[0].y }, { x: -RUN_IN_PX / 2, y: points[0].y }, ...points];
    this.groundPoints = ground;

    drawSkyline(this, MAP_WIDTH, this.scale.width, this.scale.height);
    buildTerrainFromSegments(this.matter, [ground]);
    drawTerrain(this, [ground], { fillColor: TERRAIN_FILL_COLOR, edgeColor, floorY: height + 2400 });
    drawDateMarkers(this, this.dateMarkers(series, points), edgeColor);

    const spawn = computeSpawn(ground, {
      wheelbase: TUNING.BIKE.WHEELBASE,
      wheelRadius: TUNING.BIKE.WHEEL_RADIUS,
      startMargin: 40,
      clearance: 80,
    });
    drawFlag(this, 0, points[0].y, "START", edgeColor);
    const finishX = MAP_WIDTH - TUNING.HUD.FINISH_LINE_MARGIN;
    drawFlag(this, finishX, groundYAt(points, finishX), "FINISH", edgeColor);

    this.spawnCoins(placeCoins(points));
    return spawn;
  }

  private dateMarkers(series: PriceSeries, points: TerrainPoint[]): DateMarker[] {
    const times = series.data.map((d) => d.t);
    const last = times.length - 1;
    // Multi-year maps would crowd the ground with monthly labels; thin them out.
    const stride = last > 600 ? 3 : last > 350 ? 2 : 1;
    return monthStartIndices(times)
      .filter((_, i) => i % stride === 0)
      .map((i) => {
        const x = (i / last) * MAP_WIDTH;
        return {
          x,
          groundY: groundYAt(points, x),
          label: monthLabel(times[i]),
          price: formatPrice(series.data[i].price, series.currency),
        };
      });
  }

  private spawnCoins(placements: CoinPlacement[]): void {
    if (!this.textures.exists(COIN_TEXTURE)) {
      const size = COIN_RADIUS * 2 + 4;
      const g = this.make.graphics({ x: 0, y: 0 }, false);
      g.fillStyle(0xffc933, 1);
      g.fillCircle(size / 2, size / 2, COIN_RADIUS);
      g.lineStyle(3, 0xb07d12, 1);
      g.strokeCircle(size / 2, size / 2, COIN_RADIUS - 2);
      // A "$": two bars and an S approximated with arcs keeps this texture text-free.
      g.lineStyle(4, 0x8a5c00, 1);
      g.beginPath();
      g.arc(size / 2, size / 2 - 5, 6, Math.PI * 0.1, Math.PI * 1.5, true);
      g.strokePath();
      g.beginPath();
      g.arc(size / 2, size / 2 + 5, 6, Math.PI * 1.1, Math.PI * 0.5, true);
      g.strokePath();
      g.lineBetween(size / 2, size / 2 - 15, size / 2, size / 2 + 15);
      g.generateTexture(COIN_TEXTURE, size, size);
      g.destroy();
    }

    this.coins = placements.map((placement) => ({
      placement,
      image: this.add.image(placement.x, placement.y, COIN_TEXTURE).setDepth(3),
      collected: false,
    }));
    for (const coin of this.coins) {
      this.tweens.add({
        targets: coin.image,
        scaleX: 0.25,
        duration: 700,
        yoyo: true,
        repeat: -1,
        ease: "Sine.easeInOut",
        delay: (coin.placement.x % 700) | 0,
      });
    }
  }

  private collectCoins(): void {
    const r2 = TUNING.COINS.PICKUP_RADIUS_PX ** 2;
    const parts = [this.bike.chassis.position, this.bike.wheelRear.position, this.bike.wheelFront.position];
    const bikeX = this.bike.chassis.position.x;

    for (const coin of this.coins) {
      if (coin.collected) continue;
      const { x, y } = coin.placement;
      if (Math.abs(x - bikeX) > 300) continue;
      if (!parts.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 <= r2)) continue;

      coin.collected = true;
      this.coinsCollected++;
      this.tweens.killTweensOf(coin.image);
      this.tweens.add({
        targets: coin.image,
        y: y - 80,
        alpha: 0,
        scale: 1.5,
        duration: 350,
        ease: "Quad.easeOut",
        onComplete: () => coin.image.destroy(),
      });
    }
  }

  private setupTouchControls(): void {
    const halfWidth = this.scale.width / 2;

    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      if (pointer.x < halfWidth) this.touchBrake = true;
      else this.touchGas = true;
      // Both thumbs down at once is the jump — no extra button to hunt for.
      if (this.touchGas && this.touchBrake) this.touchJump = true;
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
    const rearGrounded = this.wheelContacts.wheelRear > 0;
    const frontGrounded = this.wheelContacts.wheelFront > 0;
    let gasDown = false;
    let brakeDown = false;

    if (!this.isRespawning && !this.finished) {
      const gas = Boolean(this.cursors.right?.isDown || this.keys.d.isDown || this.touchGas);
      const brake = Boolean(this.cursors.left?.isDown || this.keys.a.isDown || this.touchBrake);
      gasDown = gas;
      brakeDown = brake;
      const jump = Boolean(this.keys.space.isDown || this.touchJump);
      this.touchJump = false;

      // Jumping needs the ground: it is a shove off it, not a thruster.
      const grounded = rearGrounded || frontGrounded;
      if (jump && grounded && this.time.now >= this.jumpReadyAt) {
        this.bike.jump();
        this.jumpReadyAt = this.time.now + TUNING.BIKE.JUMP_COOLDOWN_MS;
        vibrate(HapticPatterns.BIG_LANDING);
      }

      this.offGroundMs = rearGrounded || frontGrounded ? 0 : this.offGroundMs + delta;
      const airborne = this.offGroundMs >= TUNING.BIKE.AIRBORNE_GRACE_MS;

      // Hill Climb Racing's whole control scheme: two pedals that mean different
      // things depending on whether you're on the ground. On the ground gas
      // drives, and brake brakes — then, once stopped, creeps backward. In the
      // air the SAME pedals pitch the bike — gas rotates back into a flip, brake
      // noses down to save a landing. That's what makes air time expressive
      // instead of something that just happens to you.
      let reversing = false;
      if (gas) {
        this.bike.gas();
        // Same input, weaker on the ground: enough to hold the nose up on a
        // steep drop, not enough to loop the bike on the flat.
        if (airborne) this.bike.leanBack();
        else this.bike.groundPitch(1);
      }
      if (brake) {
        if (airborne) this.bike.leanForward();
        else {
          if (this.bike.forwardSpeed() > TUNING.BIKE.BRAKE_TO_REVERSE_SPEED) {
            this.bike.brake();
            this.bike.groundPitch(-1);
          } else if (!gas) {
            // No nose-dip while reversing: backing up already pitches the nose
            // down, and stacking the dip on it tipped bikes over the front on
            // 30-42deg descents (brake rig).
            this.bike.reverse();
            reversing = true;
          }
        }
      }

      // Explicit lean keys stay available on keyboard for finer control.
      if (this.cursors.up?.isDown || this.keys.w.isDown) this.bike.leanBack();
      if (this.cursors.down?.isDown || this.keys.s.isDown) this.bike.leanForward();

      this.bike.clampWheelSpeed(reversing);
      this.bike.clampChassisSpin();

      if (this.bike.chassis.position.y > this.deathY) {
        this.triggerCrash();
      }

      // The rider's head is not a physics body (see Bike), so a head-plant is a
      // geometry check. It only counts when the bike is genuinely over — on a
      // climb the ground AHEAD is higher than the rider's head, which read as a
      // crash and wiped out runs on perfectly good ground.
      if (this.groundPoints.length > 0 && Math.abs(this.bike.chassis.angle) > HEAD_PLANT_MIN_TILT_RAD) {
        const head = this.bike.headPosition();
        if (head.y > groundYAt(this.groundPoints, head.x)) this.triggerCrash();
      }

      const x = this.bike.chassis.position.x;
      this.maxDistanceX = Math.max(this.maxDistanceX, x);
      if (rearGrounded && frontGrounded && Math.abs(this.bike.chassis.angle) < CHECKPOINT_MAX_TILT_RAD) {
        this.checkpointX = Math.max(this.checkpointX, x);
      }

      for (const award of this.tricks.update({
        dtMs: delta,
        rearGrounded,
        frontGrounded,
        angle: this.bike.chassis.angle,
        speed: this.bike.chassis.velocity.x,
      })) {
        this.hud.showTrick(award);
      }

      this.collectCoins();

      this.pathSampleAccMs += delta;
      if (this.pathSampleAccMs >= PATH_SAMPLE_MS && this.terrainWidth > 0) {
        this.pathSampleAccMs = 0;
        this.ridePath.push({
          x: Math.max(0, Math.min(1, x / this.terrainWidth)),
          y: Math.max(0, Math.min(1, this.bike.chassis.position.y / (this.terrainHeight || 1))),
        });
      }

      if (this.terrainWidth > 0 && x >= this.terrainWidth - TUNING.HUD.FINISH_LINE_MARGIN) {
        this.finishRide();
      }
    }

    const vx = this.bike.chassis.velocity.x;
    if (vx > 5) this.lastDirection = 1;
    else if (vx < -5) this.lastDirection = -1;

    this.followTarget.x = this.bike.chassis.position.x;
    this.followTarget.y = this.bike.chassis.position.y;
    this.cameras.main.setFollowOffset(-this.lastDirection * TUNING.WORLD.CAMERA_LOOKAHEAD, 0);

    this.hud.setPedals(gasDown, brakeDown);
    this.updateHud();
    this.bikeRenderer.draw(this.bike, delta);
  }

  private currentScore(distancePct: number): number {
    return computeScore({
      distancePct,
      trickPoints: this.tricks.totalPoints,
      coins: this.coinsCollected,
      crashes: this.crashCount,
      featured: this.featured,
    });
  }

  private updateHud(): void {
    const x = this.bike.chassis.position.x;
    const progress = this.terrainWidth > 0 ? Math.min(1, this.maxDistanceX / this.terrainWidth) : 0;

    let price: number | null = null;
    let change = 0;
    let dateLabel = "";
    if (this.series && this.prices.length > 1 && this.terrainWidth > 0) {
      const last = this.prices.length - 1;
      const index = (Math.max(0, Math.min(this.terrainWidth, x)) / this.terrainWidth) * last;
      price = valueAt(this.prices, index);
      change = price / this.prices[0] - 1;
      dateLabel = dayLabel(this.series.data[Math.max(0, Math.min(last, Math.round(index)))].t);
    }

    this.hud.update({
      score: this.currentScore(progress),
      price,
      change,
      dateLabel,
      coins: this.coinsCollected,
      elapsedMs: this.finished ? 0 : this.time.now - this.rideStartTime,
      progress: this.terrainWidth > 0 ? Math.min(1, Math.max(0, x / this.terrainWidth)) : 0,
      multiplier: this.tricks.multiplier,
    });
  }

  private triggerCrash(): void {
    if (this.isRespawning || this.finished) return;
    this.isRespawning = true;
    this.crashCount++;
    const hadStreak = this.tricks.multiplier > 1;
    this.tricks.crash();
    vibrate(HapticPatterns.CRASH);

    if (this.crashCount >= TUNING.SCORING.CRASHES_BEFORE_WIPEOUT) {
      this.hud.flash("Wiped out");
      this.finishRide();
      return;
    }

    const left = TUNING.SCORING.CRASHES_BEFORE_WIPEOUT - this.crashCount;
    this.hud.flash(`${hadStreak ? "Streak lost · " : ""}${left} ${left === 1 ? "life" : "lives"} left`);

    this.time.delayedCall(TUNING.WORLD.RESPAWN_DELAY_MS, () => {
      this.respawnAtCheckpoint();
      this.wheelContacts.wheelRear = 0;
      this.wheelContacts.wheelFront = 0;
      this.offGroundMs = 0;
      this.isRespawning = false;
    });
  }

  /**
   * Back on the bike where you were last riding cleanly, not at the start of a
   * 24,000px map — a crash costs a life and the streak, not three minutes.
   */
  private respawnAtCheckpoint(): void {
    if (this.groundPoints.length === 0) {
      this.bike.respawn();
      return;
    }
    const x = Math.max(this.startX, this.checkpointX - CHECKPOINT_BACKOFF_PX);
    const spawn = spawnAt(this.groundPoints, x, {
      wheelbase: TUNING.BIKE.WHEELBASE,
      wheelRadius: TUNING.BIKE.WHEEL_RADIUS,
      clearance: 80,
    });
    this.bike.respawnAt(spawn.x, spawn.y);
  }

  private finishRide(): void {
    if (this.finished) return;
    this.finished = true;

    const distancePct = this.terrainWidth > 0 ? Math.min(1, this.maxDistanceX / this.terrainWidth) : 0;
    const timeMs = this.time.now - this.rideStartTime;
    const score = this.currentScore(distancePct);

    const isNewBest = this.preset ? recordScore(this.preset.id, score) : false;
    addToTotals(this.maxDistanceX, this.crashCount);

    // "Completed" means ridden to the end, not merely attempted — this is what
    // unlocks vehicles, so wiping out three times shouldn't count.
    if (this.preset && distancePct >= COMPLETION_THRESHOLD) {
      recordMapCompleted(this.preset.id);
    }

    transitionToScene(this, "ResultsScene", {
      presetId: this.preset?.id,
      score,
      isNewBest,
      ridePath: this.ridePath.slice(),
      vehicleName: this.bike.vehicle.name,
      distancePct,
      timeMs,
      crashes: this.crashCount,
      tricks: this.tricks.count,
      trickPoints: this.tricks.totalPoints,
      bestTrick: this.tricks.best ? `${this.tricks.best.name} +${this.tricks.best.points}` : "",
      coins: this.coinsCollected,
      coinsTotal: this.coins.length,
      completed: distancePct >= COMPLETION_THRESHOLD,
    });
  }
}
