/**
 * Rideable vehicles, Hill Climb Racing style: a small garage where each machine
 * genuinely handles differently rather than being a recolour.
 *
 * Handling values are absolute (they replace the matching TUNING.BIKE values)
 * so a vehicle's character is readable in one place instead of being a pile of
 * multipliers you have to compose in your head.
 *
 * AIR_ROTATION_TORQUE was raised ~1.8x across the board in the second arcade
 * pass (see CLAUDE.md): torque sets how fast pitch ramps up to the shared
 * MAX_CHASSIS_ANGULAR_VELOCITY cap, and the old values took long enough to
 * reach it that lean/flip response read as physics winding up rather than an
 * arcade-instant tilt. The multiplier was applied uniformly so each vehicle's
 * relative feel (Trials still spins fastest, Chopper still slowest) is
 * unchanged — only the ramp speed changed.
 *
 * MAX_ANGULAR_VELOCITY (top speed — independent of MOTOR_TORQUE, which sets
 * climbing) was raised 25% across the board on the user's request for higher
 * base speed, then another 20% on top of that in a follow-up request — same
 * uniform-multiplier reasoning both times: every vehicle gets faster, nobody's
 * relative place in the garage moves. ~50% faster than the original values now.
 */

export type UnlockRule =
  | { kind: "always" }
  | { kind: "distance"; px: number }
  | { kind: "mapsCompleted"; count: number };

export interface VehicleHandling {
  MOTOR_TORQUE: number;
  /** Wheel spin cap in rad/step — the vehicle's top speed (radius x this x 60 px/s). */
  MAX_ANGULAR_VELOCITY: number;
  REVERSE_TORQUE: number;
  AIR_ROTATION_TORQUE: number;
  CHASSIS_MASS: number;
  WHEEL_MASS: number;
  WHEEL_RADIUS: number;
  WHEELBASE: number;
  /** Axle height below the frame; also the bike's ride height. */
  SUSPENSION_REST_LENGTH: number;
}

export interface VehicleColors {
  chassis: number;
  chassisEdge: number;
  torso: number;
  wheelRim: number;
}

/** Which silhouette BikeRenderer draws — every vehicle has its own. */
export type BikeStyle =
  | "standard"
  | "motocross"
  | "chopper"
  | "scrambler"
  | "trials"
  | "sport"
  | "hauler"
  | "rocket";

export interface Vehicle {
  id: string;
  name: string;
  blurb: string;
  style: BikeStyle;
  unlock: UnlockRule;
  handling: VehicleHandling;
  colors: VehicleColors;
}

export const VEHICLES: Vehicle[] = [
  {
    id: "commuter",
    name: "The Commuter",
    blurb: "Balanced and forgiving. Does nothing brilliantly and nothing badly.",
    style: "standard",
    unlock: { kind: "always" },
    handling: {
      MOTOR_TORQUE: 0.34,
      MAX_ANGULAR_VELOCITY: 0.31,
      REVERSE_TORQUE: 0.3,
      AIR_ROTATION_TORQUE: 0.9,
      CHASSIS_MASS: 7.0,
      WHEEL_MASS: 1.2,
      WHEEL_RADIUS: 34,
      WHEELBASE: 150,
      SUSPENSION_REST_LENGTH: 46,
    },
    colors: { chassis: 0xff5a36, chassisEdge: 0xc23f22, torso: 0x2a2f38, wheelRim: 0x444444 },
  },
  {
    id: "dirt-bike",
    name: "Dirt Bike",
    blurb: "Light and flippy. Spins up fast, lands nervous. Best air in the garage.",
    style: "motocross",
    unlock: { kind: "always" },
    handling: {
      MOTOR_TORQUE: 0.34,
      MAX_ANGULAR_VELOCITY: 0.35,
      REVERSE_TORQUE: 0.28,
      AIR_ROTATION_TORQUE: 1.12,
      CHASSIS_MASS: 5.8,
      WHEEL_MASS: 1.0,
      WHEEL_RADIUS: 32,
      WHEELBASE: 138,
      SUSPENSION_REST_LENGTH: 52,
    },
    colors: { chassis: 0x3ddc84, chassisEdge: 0x23935a, torso: 0x22282f, wheelRim: 0x4f5a52 },
  },
  {
    id: "chopper",
    name: "Chopper",
    blurb: "Long, heavy, planted. Hard to flip — which cuts both ways.",
    style: "chopper",
    unlock: { kind: "always" },
    handling: {
      MOTOR_TORQUE: 0.44,
      MAX_ANGULAR_VELOCITY: 0.28,
      REVERSE_TORQUE: 0.38,
      AIR_ROTATION_TORQUE: 0.72,
      CHASSIS_MASS: 10.5,
      WHEEL_MASS: 1.6,
      WHEEL_RADIUS: 36,
      WHEELBASE: 196,
      SUSPENSION_REST_LENGTH: 40,
    },
    colors: { chassis: 0xb026ff, chassisEdge: 0x7a1ab3, torso: 0x2b2233, wheelRim: 0x5a4a66 },
  },
  {
    id: "scrambler",
    name: "Scrambler",
    blurb: "Tall suspension that eats rough ground. Soaks up landings others wash out on.",
    style: "scrambler",
    unlock: { kind: "always" },
    handling: {
      MOTOR_TORQUE: 0.38,
      MAX_ANGULAR_VELOCITY: 0.34,
      REVERSE_TORQUE: 0.32,
      AIR_ROTATION_TORQUE: 0.94,
      CHASSIS_MASS: 7.2,
      WHEEL_MASS: 1.3,
      WHEEL_RADIUS: 38,
      WHEELBASE: 162,
      SUSPENSION_REST_LENGTH: 60,
    },
    colors: { chassis: 0xf7931a, chassisEdge: 0xb96a0c, torso: 0x2f2820, wheelRim: 0x6b5a44 },
  },
  {
    id: "trials",
    name: "Trials Bike",
    blurb: "Short, precise, absurd rotation authority. Made for people who land on purpose.",
    style: "trials",
    unlock: { kind: "always" },
    handling: {
      MOTOR_TORQUE: 0.32,
      MAX_ANGULAR_VELOCITY: 0.25,
      REVERSE_TORQUE: 0.34,
      AIR_ROTATION_TORQUE: 1.4,
      CHASSIS_MASS: 5.2,
      WHEEL_MASS: 0.9,
      WHEEL_RADIUS: 33,
      WHEELBASE: 124,
      SUSPENSION_REST_LENGTH: 50,
    },
    colors: { chassis: 0x4fd1ff, chassisEdge: 0x2b8fb3, torso: 0x1f2a30, wheelRim: 0x46606b },
  },
  {
    id: "superbike",
    name: "Superbike",
    blurb: "Silly amounts of drive. Gets to the far end fastest, if you can hold on.",
    style: "sport",
    unlock: { kind: "always" },
    handling: {
      MOTOR_TORQUE: 0.44,
      MAX_ANGULAR_VELOCITY: 0.46,
      REVERSE_TORQUE: 0.34,
      AIR_ROTATION_TORQUE: 0.83,
      CHASSIS_MASS: 7.6,
      WHEEL_MASS: 1.1,
      WHEEL_RADIUS: 33,
      WHEELBASE: 152,
      SUSPENSION_REST_LENGTH: 38,
    },
    colors: { chassis: 0xff2d55, chassisEdge: 0xb3193a, torso: 0x2a1f26, wheelRim: 0x6b4450 },
  },
  {
    id: "hauler",
    name: "The Hauler",
    blurb: "Enormous wheels, enormous mass. Rolls over terrain that stops everything else.",
    style: "hauler",
    unlock: { kind: "always" },
    handling: {
      MOTOR_TORQUE: 0.62,
      MAX_ANGULAR_VELOCITY: 0.28,
      REVERSE_TORQUE: 0.46,
      AIR_ROTATION_TORQUE: 0.79,
      CHASSIS_MASS: 13.0,
      WHEEL_MASS: 2.2,
      WHEEL_RADIUS: 48,
      WHEELBASE: 190,
      SUSPENSION_REST_LENGTH: 58,
    },
    colors: { chassis: 0xc9a227, chassisEdge: 0x8e7119, torso: 0x2e2a1d, wheelRim: 0x6b6144 },
  },
  {
    id: "rocket-sled",
    name: "Rocket Sled",
    blurb: "Barely a vehicle. Absurd speed, no forgiveness.",
    style: "rocket",
    unlock: { kind: "always" },
    handling: {
      // Was 0.46: the highest drive force per unit weight in the garage (small
      // wheels, light frame) by ~35%, enough that any nose lift under held gas
      // became a self-sustaining wheelie over backward (brake rig). 0.35 puts it
      // level with the others; top speed is MAX_ANGULAR_VELOCITY and unchanged.
      MOTOR_TORQUE: 0.35,
      // Capped short of the +20% uniform bump: 0.48 was already close to the
      // MAX_ANGULAR_VELOCITY < 0.5 physical sanity ceiling (vehicles.test.ts —
      // past that the wheel is sliding, not gripping), and 0.58 broke it.
      MAX_ANGULAR_VELOCITY: 0.49,
      REVERSE_TORQUE: 0.4,
      AIR_ROTATION_TORQUE: 1.19,
      CHASSIS_MASS: 6.4,
      WHEEL_MASS: 1.0,
      WHEEL_RADIUS: 30,
      WHEELBASE: 132,
      SUSPENSION_REST_LENGTH: 34,
    },
    colors: { chassis: 0xffffff, chassisEdge: 0x9aa0a6, torso: 0x1b1b1f, wheelRim: 0x8a8f94 },
  },
];

export const DEFAULT_VEHICLE_ID = VEHICLES[0].id;

export interface UnlockProgress {
  totalDistance: number;
  mapsCompleted: number;
}

export function isVehicleUnlocked(vehicle: Vehicle, progress: UnlockProgress): boolean {
  switch (vehicle.unlock.kind) {
    case "always":
      return true;
    case "distance":
      return progress.totalDistance >= vehicle.unlock.px;
    case "mapsCompleted":
      return progress.mapsCompleted >= vehicle.unlock.count;
  }
}

/** Human-readable "what do I have to do" line for a locked vehicle. */
export function describeUnlock(vehicle: Vehicle, progress: UnlockProgress): string {
  switch (vehicle.unlock.kind) {
    case "always":
      return "Available from the start";
    case "distance": {
      const need = vehicle.unlock.px;
      const have = Math.min(progress.totalDistance, need);
      return `Ride ${Math.round(need / 1000)}k total distance (${Math.round(have / 1000)}k so far)`;
    }
    case "mapsCompleted": {
      const need = vehicle.unlock.count;
      const have = Math.min(progress.mapsCompleted, need);
      return `Finish ${need} maps (${have} so far)`;
    }
  }
}

export function getVehicle(id: string | undefined): Vehicle {
  return VEHICLES.find((v) => v.id === id) ?? VEHICLES[0];
}
