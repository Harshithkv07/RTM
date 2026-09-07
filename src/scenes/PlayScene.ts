import Phaser from "phaser";
import { TUNING } from "../config/tuning";
import { TEST_TRACK_SEGMENTS, GROUND_Y } from "../config/testTrack";
import { Bike } from "../systems/Bike";
import { buildTerrainFromSegments } from "../systems/TerrainBuilder";

const WORLD_BOUNDS = { x: -200, y: -2000, width: 5800, height: 4000 };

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

  constructor() {
    super("PlayScene");
  }

  create(): void {
    this.matter.world.setBounds(WORLD_BOUNDS.x, WORLD_BOUNDS.y, WORLD_BOUNDS.width, WORLD_BOUNDS.height);
    this.matter.world.setGravity(0, TUNING.WORLD.GRAVITY_Y);

    buildTerrainFromSegments(this.matter, TEST_TRACK_SEGMENTS);

    this.bike = new Bike(this, 150, GROUND_Y - 80);

    this.cursors = this.input.keyboard!.createCursorKeys();
    const rawKeys = this.input.keyboard!.addKeys("W,A,S,D") as Record<
      "W" | "A" | "S" | "D",
      Phaser.Input.Keyboard.Key
    >;
    this.keys = { w: rawKeys.W, a: rawKeys.A, s: rawKeys.S, d: rawKeys.D };

    this.cameras.main.setBounds(WORLD_BOUNDS.x, WORLD_BOUNDS.y, WORLD_BOUNDS.width, WORLD_BOUNDS.height);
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
