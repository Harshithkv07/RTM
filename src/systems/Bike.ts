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

export class Bike {
  readonly chassis: MatterJS.BodyType;
  readonly wheelRear: MatterJS.BodyType;
  readonly wheelFront: MatterJS.BodyType;
  readonly headPart: MatterJS.BodyType;

  private readonly spawnX: number;
  private readonly spawnY: number;
  private readonly wheelOffsetY: number;

  readonly vehicle: Vehicle;

  constructor(scene: Phaser.Scene, x: number, y: number, vehicle?: Vehicle) {
    this.vehicle = vehicle ?? getVehicle(undefined);
    // A vehicle overrides the handling half of TUNING.BIKE; everything else
    // (rider proportions, damping, clamps) stays shared across the garage.
    const cfg = { ...TUNING.BIKE, ...this.vehicle.handling };
    this.spawnX = x;
    this.spawnY = y;
    this.wheelOffsetY = cfg.CHASSIS_HEIGHT / 2 + cfg.SUSPENSION_REST_LENGTH;

    const group = Body.nextGroup(true);

    const chassisPart = Bodies.rectangle(x, y, cfg.CHASSIS_WIDTH, cfg.CHASSIS_HEIGHT, {
      label: "chassis",
      chamfer: { radius: cfg.CHASSIS_HEIGHT / 2 },
      collisionFilter: collisionFilter(group),
    });

    const torsoY = y - cfg.CHASSIS_HEIGHT / 2 - cfg.TORSO_HEIGHT / 2;
    const torsoPart = Bodies.rectangle(x, torsoY, cfg.TORSO_WIDTH, cfg.TORSO_HEIGHT, {
      label: "torso",
      chamfer: { radius: cfg.TORSO_WIDTH / 2 },
      collisionFilter: collisionFilter(group),
    });

    const headY = y - cfg.CHASSIS_HEIGHT / 2 - cfg.TORSO_HEIGHT - cfg.HEAD_RADIUS;
    const headPart = Bodies.circle(x, headY, cfg.HEAD_RADIUS, {
      label: "head",
      collisionFilter: collisionFilter(group),
    });

    const chassis = Body.create({ label: "bike" }) as unknown as MatterJS.BodyType;
    Body.setParts(chassis, [chassisPart, torsoPart, headPart]);
    Body.setMass(chassis, cfg.CHASSIS_MASS);
    chassis.frictionAir = cfg.CHASSIS_ANGULAR_DAMPING;

    const wheelRear = Bodies.circle(x - cfg.WHEELBASE / 2, y + this.wheelOffsetY, cfg.WHEEL_RADIUS, {
      label: "wheelRear",
      friction: cfg.WHEEL_FRICTION,
      frictionStatic: cfg.WHEEL_FRICTION_STATIC,
      collisionFilter: collisionFilter(group),
    });
    Body.setMass(wheelRear, cfg.WHEEL_MASS);

    const wheelFront = Bodies.circle(x + cfg.WHEELBASE / 2, y + this.wheelOffsetY, cfg.WHEEL_RADIUS, {
      label: "wheelFront",
      friction: cfg.WHEEL_FRICTION,
      frictionStatic: cfg.WHEEL_FRICTION_STATIC,
      collisionFilter: collisionFilter(group),
    });
    Body.setMass(wheelFront, cfg.WHEEL_MASS);

    const constraintRear = Constraint.create({
      bodyA: chassis,
      pointA: { x: -cfg.WHEELBASE / 2, y: cfg.CHASSIS_HEIGHT / 2 },
      bodyB: wheelRear,
      stiffness: cfg.SUSPENSION_STIFFNESS,
      damping: cfg.SUSPENSION_DAMPING,
      length: cfg.SUSPENSION_REST_LENGTH,
    });

    const constraintFront = Constraint.create({
      bodyA: chassis,
      pointA: { x: cfg.WHEELBASE / 2, y: cfg.CHASSIS_HEIGHT / 2 },
      bodyB: wheelFront,
      stiffness: cfg.SUSPENSION_STIFFNESS,
      damping: cfg.SUSPENSION_DAMPING,
      length: cfg.SUSPENSION_REST_LENGTH,
    });

    scene.matter.world.add([chassis, wheelRear, wheelFront, constraintRear, constraintFront]);

    this.chassis = chassis;
    this.wheelRear = wheelRear;
    this.wheelFront = wheelFront;
    this.headPart = headPart;
  }

  gas(): void {
    this.wheelRear.torque = this.vehicle.handling.MOTOR_TORQUE;
  }

  reverse(): void {
    this.wheelRear.torque = -this.vehicle.handling.BRAKE_TORQUE;
  }

  leanBack(): void {
    this.chassis.torque = -this.vehicle.handling.AIR_ROTATION_TORQUE;
  }

  leanForward(): void {
    this.chassis.torque = this.vehicle.handling.AIR_ROTATION_TORQUE;
  }

  clampWheelSpeed(): void {
    const max = TUNING.BIKE.MAX_ANGULAR_VELOCITY;
    for (const wheel of [this.wheelRear, this.wheelFront]) {
      if (Math.abs(wheel.angularVelocity) > max) {
        Body.setAngularVelocity(wheel, Math.sign(wheel.angularVelocity) * max);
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

  respawn(): void {
    const cfg = { ...TUNING.BIKE, ...this.vehicle.handling };

    Body.setPosition(this.chassis, { x: this.spawnX, y: this.spawnY });
    Body.setAngle(this.chassis, 0);
    Body.setVelocity(this.chassis, { x: 0, y: 0 });
    Body.setAngularVelocity(this.chassis, 0);

    Body.setPosition(this.wheelRear, { x: this.spawnX - cfg.WHEELBASE / 2, y: this.spawnY + this.wheelOffsetY });
    Body.setAngle(this.wheelRear, 0);
    Body.setVelocity(this.wheelRear, { x: 0, y: 0 });
    Body.setAngularVelocity(this.wheelRear, 0);

    Body.setPosition(this.wheelFront, { x: this.spawnX + cfg.WHEELBASE / 2, y: this.spawnY + this.wheelOffsetY });
    Body.setAngle(this.wheelFront, 0);
    Body.setVelocity(this.wheelFront, { x: 0, y: 0 });
    Body.setAngularVelocity(this.wheelFront, 0);
  }
}
