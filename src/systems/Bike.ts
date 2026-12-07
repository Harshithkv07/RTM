import Phaser from "phaser";
import { TUNING } from "../config/tuning";
import { getVehicle, type Vehicle } from "../data/vehicles";

// `MatterJS` is a type-only UMD namespace here (no runtime global exists in
// the browser) — the real Matter library is Phaser's own re-export at
// Phaser.Physics.Matter.Matter. Cast it to the MatterJS statics' types.
const MatterLib = (Phaser.Physics.Matter as any).Matter as {
  Body: typeof MatterJS.Body;
  Bodies: typeof MatterJS.Bodies;
  Constraint: typeof MatterJS.Constraint;
};
const { Body, Bodies, Constraint } = MatterLib;

// Matter's typings require a full ICollisionFilter, but the engine merges
// partial filters with its own defaults at runtime — this is a safe cast.
function collisionFilter(group: number): MatterJS.ICollisionFilter {
  return { group } as MatterJS.ICollisionFilter;
}

/**
 * The bike: ONE frame body with a wheel pinned at each end.
 *
 * Every part of that was arrived at by measurement, and the earlier versions
 * are worth knowing about because each looked reasonable at the time:
 *
 * - **The rider used to be part of the physics body** (frame + torso + head
 *   fused with `setParts`). A compound body with wheels pinned 59px below its
 *   centre of mass does not settle in Matter: rigged on flat ground with no
 *   input at all, it gained height every frame and floated away. That was the
 *   real cause of the bike hopping along flat ground, spinning its wheel and
 *   stalling on gentle climbs. The rider is drawn now, not simulated, and a
 *   head-plant is worked out geometrically (see `headPosition`).
 * - **One soft constraint per wheel is a pendulum**: under drive the rear wheel
 *   swung forward around its mount and lifted clear of the ground.
 * - **Two constraints per wheel** (twin springs, or a rigid arm plus a shock)
 *   are over-constrained: both can only hold at one wheel position, so they
 *   fight and pump energy in — measured at 93% airborne on FLAT ground.
 *
 * So: pinned axles, exactly as Matter's own vehicle helper does it. There is no
 * suspension travel in the physics; the renderer is free to fake it.
 *
 * The masses are the other way up from the original too — a bike's weight is
 * its engine and rider, not its wheels (it was 4 per wheel against a 1.2 frame,
 * a dumbbell with a feather for a body).
 */
export class Bike {
  readonly chassis: MatterJS.BodyType;
  readonly wheelRear: MatterJS.BodyType;
  readonly wheelFront: MatterJS.BodyType;

  private readonly spawnX: number;
  private readonly spawnY: number;
  private readonly wheelOffsetY: number;
  private readonly headLocalY: number;

  readonly vehicle: Vehicle;

  constructor(scene: Phaser.Scene, x: number, y: number, vehicle?: Vehicle) {
    this.vehicle = vehicle ?? getVehicle(undefined);
    // A vehicle overrides the handling half of TUNING.BIKE; everything else
    // (rider proportions, damping, clamps) stays shared across the garage.
    const cfg = { ...TUNING.BIKE, ...this.vehicle.handling };
    this.spawnX = x;
    this.spawnY = y;
    this.wheelOffsetY = cfg.CHASSIS_HEIGHT / 2 + cfg.SUSPENSION_REST_LENGTH;
    this.headLocalY = -(cfg.CHASSIS_HEIGHT / 2 + cfg.TORSO_HEIGHT + cfg.HEAD_RADIUS);

    const group = Body.nextGroup(true);

    const chassis = Bodies.rectangle(x, y, cfg.CHASSIS_WIDTH, cfg.CHASSIS_HEIGHT, {
      label: "chassis",
      chamfer: { radius: cfg.CHASSIS_HEIGHT / 2 },
      collisionFilter: collisionFilter(group),
    });
    Body.setMass(chassis, cfg.CHASSIS_MASS);
    chassis.frictionAir = cfg.CHASSIS_ANGULAR_DAMPING;

    const wheelRear = Bodies.circle(x - cfg.WHEELBASE / 2, y + this.wheelOffsetY, cfg.WHEEL_RADIUS, {
      label: "wheelRear",
      friction: cfg.WHEEL_FRICTION,
      frictionStatic: cfg.WHEEL_FRICTION_STATIC,
      restitution: TUNING.BIKE.WHEEL_RESTITUTION,
      collisionFilter: collisionFilter(group),
    });
    Body.setMass(wheelRear, cfg.WHEEL_MASS);

    const wheelFront = Bodies.circle(x + cfg.WHEELBASE / 2, y + this.wheelOffsetY, cfg.WHEEL_RADIUS, {
      label: "wheelFront",
      friction: cfg.WHEEL_FRICTION,
      frictionStatic: cfg.WHEEL_FRICTION_STATIC,
      restitution: TUNING.BIKE.WHEEL_RESTITUTION,
      collisionFilter: collisionFilter(group),
    });
    Body.setMass(wheelFront, cfg.WHEEL_MASS);

    scene.matter.world.add([
      chassis,
      wheelRear,
      wheelFront,
      this.axle(chassis, wheelRear, -cfg.WHEELBASE / 2),
      this.axle(chassis, wheelFront, cfg.WHEELBASE / 2),
    ]);

    this.chassis = chassis;
    this.wheelRear = wheelRear;
    this.wheelFront = wheelFront;
  }

  /** Pins a wheel to the frame: it can spin, and do nothing else. */
  private axle(chassis: MatterJS.BodyType, wheel: MatterJS.BodyType, mountX: number): MatterJS.ConstraintType {
    return Constraint.create({
      bodyA: chassis,
      pointA: { x: mountX, y: this.wheelOffsetY },
      bodyB: wheel,
      pointB: { x: 0, y: 0 },
      stiffness: 1,
      length: 0,
    });
  }

  /**
   * Where the rider's head is, from the frame's position and angle. The head is
   * not a physics body any more (see the class comment), so the crash check
   * compares this point against the ground.
   */
  headPosition(): { x: number; y: number } {
    const sin = Math.sin(this.chassis.angle);
    const cos = Math.cos(this.chassis.angle);
    return {
      x: this.chassis.position.x - this.headLocalY * sin,
      y: this.chassis.position.y + this.headLocalY * cos,
    };
  }

  /**
   * A hop off the ground. Chart terrain has broad, rolling crests — at riding
   * speed a bike only leaves the ground on a crest tighter than ~70px radius,
   * so without this there is no air on a real chart, and with no air there are
   * no flips. Sharpening the terrain into ramps instead would mean drawing
   * something that isn't the chart.
   */
  jump(): void {
    const speed = TUNING.BIKE.JUMP_SPEED;
    for (const body of [this.chassis, this.wheelRear, this.wheelFront]) {
      Body.setVelocity(body, { x: body.velocity.x, y: body.velocity.y - speed });
    }
  }

  /**
   * Both wheels driven at FULL torque, not split — matches the reference Hill
   * Climb clone's DriveCar.cs exactly (it torques both tyres by the same full
   * amount every frame). Raised from the split (MOTOR_TORQUE/2 each) used when
   * this was first added: for max correlation with the reference AND more
   * speed/climbing power in one move. This does roughly double total drive
   * force versus the original rear-only calibration (0.34 held a 38deg climb)
   * — maps will climb noticeably easier than that number suggests now.
   *
   * Measured on the brake rig: drive alone holds every vehicle within 2deg of
   * level under sustained gas on flat ground, so the doubled drive isn't a
   * wheelie risk by itself — ground-pitch flips came from the pedals' lean
   * torque instead (see GROUND_PITCH_AUTHORITY).
   */
  gas(): void {
    const torque = this.vehicle.handling.MOTOR_TORQUE;
    this.wheelRear.torque = torque;
    this.wheelFront.torque = torque;
  }

  /**
   * The ground brake, Hill Climb Racing style: it slows the bike and does not
   * drive it backward — that's `reverse`, which only takes over once the bike
   * has stopped (see PlayScene).
   *
   * Arcade on purpose. A physical brake (slow the wheels, let tyre friction
   * stop the bike) pushes back at ground level, below the centre of mass, and
   * pitches the bike over its front wheel — measured on the brake rig: hard
   * enough to stop on a 20deg descent and nearly every vehicle somersaulted;
   * soft enough not to, and none of them could stop at all. So instead the
   * whole bike (frame and both wheels together) loses forward speed along its
   * own axis, which slows it without any pitching moment, and the wheels are
   * set to roll at the new speed so the tyres don't fight it.
   */
  brake(): void {
    const { BRAKE_DECEL, BRAKE_DRAG } = TUNING.BIKE;
    const dirX = Math.cos(this.chassis.angle);
    const dirY = Math.sin(this.chassis.angle);
    const speed = this.forwardSpeed();
    if (speed <= 0) return;
    const newSpeed = Math.max(0, speed - BRAKE_DECEL - BRAKE_DRAG * speed);
    const dv = newSpeed - speed;
    for (const body of [this.chassis, this.wheelRear, this.wheelFront]) {
      Body.setVelocity(body, { x: body.velocity.x + dv * dirX, y: body.velocity.y + dv * dirY });
    }
    const rolling = newSpeed / this.vehicle.handling.WHEEL_RADIUS;
    for (const wheel of [this.wheelRear, this.wheelFront]) {
      Body.setAngularVelocity(wheel, Math.min(wheel.angularVelocity, rolling));
    }
  }

  /**
   * Split across both wheels, unlike gas: REVERSE_TORQUE is the TOTAL, as it
   * was when only the rear wheel drove. Applied in full to each wheel it
   * doubled, and backing up that hard pitches the nose down enough to tip the
   * Trials bike over the front on a 42deg descent (brake rig). Reverse is a
   * slow creep anyway (REVERSE_SPEED_FACTOR), so it doesn't need the shove.
   */
  reverse(): void {
    const torque = -this.vehicle.handling.REVERSE_TORQUE / 2;
    this.wheelRear.torque = torque;
    this.wheelFront.torque = torque;
  }

  /** Speed along the frame's own axis, px/step: positive moving forward, whatever the slope. */
  forwardSpeed(): number {
    const { x, y } = this.chassis.velocity;
    return x * Math.cos(this.chassis.angle) + y * Math.sin(this.chassis.angle);
  }

  /** Full air authority: flips and landing saves. */
  leanBack(): void {
    this.chassis.torque = -this.vehicle.handling.AIR_ROTATION_TORQUE;
  }

  leanForward(): void {
    this.chassis.torque = this.vehicle.handling.AIR_ROTATION_TORQUE;
  }

  /**
   * The pedals' weaker pitch authority while grounded: 1 lifts the nose (gas),
   * -1 dips it (brake). Sized to the vehicle's own weight and wheelbase so it
   * can hold a nose up over a drop but never tip a bike over on the flat —
   * see GROUND_PITCH_AUTHORITY.
   */
  groundPitch(direction: 1 | -1): void {
    // The pedal may tilt the nose up to GROUND_PITCH_MAX_ANGLE away from the
    // direction the bike is actually travelling, and no further. Without a
    // limit, a held throttle at speed slowly tilted the Rocket Sled (and others
    // down steep descents) all the way over backward (brake rig). Measuring
    // against the direction of travel rather than the ground keeps the drop
    // rescue working: cresting a drop the bike is still travelling level, so
    // gas can still hold the nose up exactly when it's needed.
    if (this.pitchFromTravel() * direction > TUNING.BIKE.GROUND_PITCH_MAX_ANGLE) return;
    const { CHASSIS_MASS, WHEELBASE } = this.vehicle.handling;
    this.chassis.torque = -direction * TUNING.BIKE.GROUND_PITCH_AUTHORITY * CHASSIS_MASS * (WHEELBASE / 2);
  }

  /**
   * Radians the frame is pitched nose-UP relative to its line of travel
   * (negative = nose down), whichever way it's rolling. 0 when nearly stopped,
   * where the direction of travel means nothing.
   */
  private pitchFromTravel(): number {
    const { x: vx, y: vy } = this.chassis.velocity;
    if (Math.hypot(vx, vy) < TUNING.BIKE.BRAKE_TO_REVERSE_SPEED) return 0;
    const cos = Math.cos(this.chassis.angle);
    const sin = Math.sin(this.chassis.angle);
    const along = vx * cos + vy * sin;
    // Frame-down component; a travel line below the frame's axis means nose up.
    const across = -vx * sin + vy * cos;
    return Math.atan2(across * Math.sign(along || 1), Math.abs(along));
  }

  /**
   * Caps wheel spin, allowing a slip margin over the speed the bike is actually
   * doing rather than one flat ceiling.
   *
   * Slip is what drives the bike — Matter turns the tyre's slip against the
   * ground into forward force, and clamping to exactly rolling speed kills the
   * drive completely (tried; the bike doesn't move). But an unlimited margin
   * costs grip where it is needed most: raising the top-speed cap for a better
   * sense of speed made climbing flaky, passing a 36° ramp and stalling on a
   * 34° one depending on how the run-up went.
   *
   * Scaling the margin with speed gives both: a fast bike may slip a lot, a
   * bike crawling up a hill may not, and the floor keeps enough spin to pull
   * away from a standstill.
   *
   * `reversing` lowers the ceiling to REVERSE_SPEED_FACTOR of top speed —
   * reverse is a slow creep in Hill Climb Racing, not a second gear.
   */
  clampWheelSpeed(reversing = false): void {
    const handling = this.vehicle.handling;
    const rolling = Math.abs(this.chassis.velocity.x) / handling.WHEEL_RADIUS;
    const ceiling = handling.MAX_ANGULAR_VELOCITY * (reversing ? TUNING.BIKE.REVERSE_SPEED_FACTOR : 1);
    const allowed = Math.min(
      ceiling,
      Math.max(TUNING.BIKE.TRACTION_MIN_SPIN, rolling * (1 + TUNING.BIKE.TRACTION_SLIP))
    );
    for (const wheel of [this.wheelRear, this.wheelFront]) {
      if (Math.abs(wheel.angularVelocity) > allowed) {
        Body.setAngularVelocity(wheel, Math.sign(wheel.angularVelocity) * allowed);
      }
    }
  }

  /** Keeps pitch rate arcade-controllable instead of letting torque accumulate without limit. */
  clampChassisSpin(): void {
    const max = TUNING.BIKE.MAX_CHASSIS_ANGULAR_VELOCITY;
    if (Math.abs(this.chassis.angularVelocity) > max) {
      Body.setAngularVelocity(this.chassis, Math.sign(this.chassis.angularVelocity) * max);
    }
  }

  /** Back to the start of the map. */
  respawn(): void {
    this.respawnAt(this.spawnX, this.spawnY);
  }

  /** Upright and at rest at (x, y) — a mid-ride checkpoint. */
  respawnAt(x: number, y: number): void {
    const cfg = { ...TUNING.BIKE, ...this.vehicle.handling };

    Body.setPosition(this.chassis, { x, y });
    Body.setAngle(this.chassis, 0);
    Body.setVelocity(this.chassis, { x: 0, y: 0 });
    Body.setAngularVelocity(this.chassis, 0);

    for (const [wheel, dx] of [
      [this.wheelRear, -cfg.WHEELBASE / 2],
      [this.wheelFront, cfg.WHEELBASE / 2],
    ] as const) {
      Body.setPosition(wheel, { x: x + dx, y: y + this.wheelOffsetY });
      Body.setAngle(wheel, 0);
      Body.setVelocity(wheel, { x: 0, y: 0 });
      Body.setAngularVelocity(wheel, 0);
    }
  }
}
