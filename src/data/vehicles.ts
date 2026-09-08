/**
 * Rideable vehicles, Hill Climb Racing style: a small garage where each machine
 * genuinely handles differently rather than being a recolour.
 *
 * Handling values are absolute (they replace the matching TUNING.BIKE values)
 * so a vehicle's character is readable in one place instead of being a pile of
 * multipliers you have to compose in your head.
 */

export type UnlockRule =
  | { kind: "always" }
  | { kind: "distance"; px: number }
  | { kind: "mapsCompleted"; count: number };

export interface VehicleHandling {
  MOTOR_TORQUE: number;
  BRAKE_TORQUE: number;
  AIR_ROTATION_TORQUE: number;
  CHASSIS_MASS: number;
  WHEEL_MASS: number;
  WHEEL_RADIUS: number;
  WHEELBASE: number;
  SUSPENSION_STIFFNESS: number;
  SUSPENSION_DAMPING: number;
  SUSPENSION_REST_LENGTH: number;
}

export interface VehicleColors {
  chassis: number;
  chassisEdge: number;
  torso: number;
  wheelRim: number;
}

export interface Vehicle {
  id: string;
  name: string;
  blurb: string;
  unlock: UnlockRule;
  handling: VehicleHandling;
  colors: VehicleColors;
}

export const VEHICLES: Vehicle[] = [
  {
    id: "commuter",
    name: "The Commuter",
    blurb: "Balanced and forgiving. Does nothing brilliantly and nothing badly.",
    unlock: { kind: "always" },
    handling: {
      MOTOR_TORQUE: 2.4,
      BRAKE_TORQUE: 1.5,
      AIR_ROTATION_TORQUE: 3,
      CHASSIS_MASS: 1.2,
      WHEEL_MASS: 4,
      WHEEL_RADIUS: 34,
      WHEELBASE: 150,
      SUSPENSION_STIFFNESS: 0.35,
      SUSPENSION_DAMPING: 0.15,
      SUSPENSION_REST_LENGTH: 46,
    },
    colors: { chassis: 0xff5a36, chassisEdge: 0xc23f22, torso: 0x2a2f38, wheelRim: 0x444444 },
  },
  {
    id: "dirt-bike",
    name: "Dirt Bike",
    blurb: "Light and flippy. Spins up fast, lands nervous. Best air in the garage.",
    unlock: { kind: "always" },
    handling: {
      MOTOR_TORQUE: 2.6,
      BRAKE_TORQUE: 1.4,
      AIR_ROTATION_TORQUE: 4.2,
      CHASSIS_MASS: 0.9,
      WHEEL_MASS: 3,
      WHEEL_RADIUS: 32,
      WHEELBASE: 138,
      SUSPENSION_STIFFNESS: 0.3,
      SUSPENSION_DAMPING: 0.12,
      SUSPENSION_REST_LENGTH: 54,
    },
    colors: { chassis: 0x3ddc84, chassisEdge: 0x23935a, torso: 0x22282f, wheelRim: 0x4f5a52 },
  },
  {
    id: "chopper",
    name: "Chopper",
    blurb: "Long, heavy, planted. Hard to flip — which cuts both ways.",
    unlock: { kind: "always" },
    handling: {
      MOTOR_TORQUE: 2.2,
      BRAKE_TORQUE: 1.8,
      AIR_ROTATION_TORQUE: 2,
      CHASSIS_MASS: 2.2,
      WHEEL_MASS: 5,
      WHEEL_RADIUS: 36,
      WHEELBASE: 196,
      SUSPENSION_STIFFNESS: 0.5,
      SUSPENSION_DAMPING: 0.22,
      SUSPENSION_REST_LENGTH: 40,
    },
    colors: { chassis: 0xb026ff, chassisEdge: 0x7a1ab3, torso: 0x2b2233, wheelRim: 0x5a4a66 },
  },
  {
    id: "scrambler",
    name: "Scrambler",
    blurb: "Tall suspension that eats rough ground. Soaks up landings others wash out on.",
    unlock: { kind: "distance", px: 60000 },
    handling: {
      MOTOR_TORQUE: 2.5,
      BRAKE_TORQUE: 1.6,
      AIR_ROTATION_TORQUE: 3.2,
      CHASSIS_MASS: 1.3,
      WHEEL_MASS: 4.2,
      WHEEL_RADIUS: 38,
      WHEELBASE: 162,
      SUSPENSION_STIFFNESS: 0.26,
      SUSPENSION_DAMPING: 0.2,
      SUSPENSION_REST_LENGTH: 66,
    },
    colors: { chassis: 0xf7931a, chassisEdge: 0xb96a0c, torso: 0x2f2820, wheelRim: 0x6b5a44 },
  },
  {
    id: "trials",
    name: "Trials Bike",
    blurb: "Short, precise, absurd rotation authority. Made for people who land on purpose.",
    unlock: { kind: "mapsCompleted", count: 3 },
    handling: {
      MOTOR_TORQUE: 2.3,
      BRAKE_TORQUE: 2,
      AIR_ROTATION_TORQUE: 5,
      CHASSIS_MASS: 0.85,
      WHEEL_MASS: 3.2,
      WHEEL_RADIUS: 33,
      WHEELBASE: 124,
      SUSPENSION_STIFFNESS: 0.42,
      SUSPENSION_DAMPING: 0.18,
      SUSPENSION_REST_LENGTH: 50,
    },
    colors: { chassis: 0x4fd1ff, chassisEdge: 0x2b8fb3, torso: 0x1f2a30, wheelRim: 0x46606b },
  },
  {
    id: "superbike",
    name: "Superbike",
    blurb: "Silly amounts of drive. Gets to the far end fastest, if you can hold on.",
    unlock: { kind: "distance", px: 180000 },
    handling: {
      MOTOR_TORQUE: 3.4,
      BRAKE_TORQUE: 2,
      AIR_ROTATION_TORQUE: 2.8,
      CHASSIS_MASS: 1.1,
      WHEEL_MASS: 3.6,
      WHEEL_RADIUS: 33,
      WHEELBASE: 152,
      SUSPENSION_STIFFNESS: 0.48,
      SUSPENSION_DAMPING: 0.2,
      SUSPENSION_REST_LENGTH: 38,
    },
    colors: { chassis: 0xff2d55, chassisEdge: 0xb3193a, torso: 0x2a1f26, wheelRim: 0x6b4450 },
  },
  {
    id: "hauler",
    name: "The Hauler",
    blurb: "Enormous wheels, enormous mass. Rolls over terrain that stops everything else.",
    unlock: { kind: "mapsCompleted", count: 6 },
    handling: {
      MOTOR_TORQUE: 3,
      BRAKE_TORQUE: 2.2,
      AIR_ROTATION_TORQUE: 2.4,
      CHASSIS_MASS: 2.6,
      WHEEL_MASS: 6.5,
      WHEEL_RADIUS: 48,
      WHEELBASE: 190,
      SUSPENSION_STIFFNESS: 0.4,
      SUSPENSION_DAMPING: 0.26,
      SUSPENSION_REST_LENGTH: 58,
    },
    colors: { chassis: 0xc9a227, chassisEdge: 0x8e7119, torso: 0x2e2a1d, wheelRim: 0x6b6144 },
  },
  {
    id: "rocket-sled",
    name: "Rocket Sled",
    blurb: "Barely a vehicle. Absurd speed, no forgiveness. The last thing you unlock.",
    unlock: { kind: "distance", px: 480000 },
    handling: {
      MOTOR_TORQUE: 4.2,
      BRAKE_TORQUE: 2.4,
      AIR_ROTATION_TORQUE: 3.6,
      CHASSIS_MASS: 0.8,
      WHEEL_MASS: 2.8,
      WHEEL_RADIUS: 30,
      WHEELBASE: 132,
      SUSPENSION_STIFFNESS: 0.6,
      SUSPENSION_DAMPING: 0.25,
      SUSPENSION_REST_LENGTH: 32,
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
