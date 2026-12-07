import { describe, expect, it } from "vitest";
import {
  DEFAULT_VEHICLE_ID,
  VEHICLES,
  describeUnlock,
  getVehicle,
  isVehicleUnlocked,
  type UnlockProgress,
  type Vehicle,
} from "./vehicles";

const FRESH: UnlockProgress = { totalDistance: 0, mapsCompleted: 0 };

/** Nothing in the garage is locked right now, so the unlock rules are tested on stand-ins. */
function withUnlock(unlock: Vehicle["unlock"]): Vehicle {
  return { ...VEHICLES[0], id: "stand-in", unlock };
}

describe("VEHICLES", () => {
  it("has unique ids and a default that exists", () => {
    expect(new Set(VEHICLES.map((v) => v.id)).size).toBe(VEHICLES.length);
    expect(VEHICLES.some((v) => v.id === DEFAULT_VEHICLE_ID)).toBe(true);
  });

  it("gives a brand-new player the whole garage", () => {
    expect(VEHICLES).toHaveLength(8);
    expect(VEHICLES.every((v) => isVehicleUnlocked(v, FRESH))).toBe(true);
  });

  it("draws every vehicle with its own silhouette", () => {
    expect(new Set(VEHICLES.map((v) => v.style)).size).toBe(VEHICLES.length);
  });

  it("actually differentiates handling rather than just recolouring", () => {
    const torques = new Set(VEHICLES.map((v) => v.handling.MOTOR_TORQUE));
    const air = new Set(VEHICLES.map((v) => v.handling.AIR_ROTATION_TORQUE));
    const wheels = new Set(VEHICLES.map((v) => v.handling.WHEEL_RADIUS));
    const speeds = new Set(VEHICLES.map((v) => v.handling.MAX_ANGULAR_VELOCITY));
    expect(speeds.size).toBeGreaterThan(3);
    expect(torques.size).toBeGreaterThan(3);
    expect(air.size).toBeGreaterThan(3);
    expect(wheels.size).toBeGreaterThan(2);
  });

  it("keeps every vehicle's handling values physically sane", () => {
    for (const v of VEHICLES) {
      expect(v.handling.MOTOR_TORQUE).toBeGreaterThan(0);
      expect(v.handling.CHASSIS_MASS).toBeGreaterThan(0);
      expect(v.handling.WHEEL_RADIUS).toBeGreaterThan(10);
      expect(v.handling.WHEELBASE).toBeGreaterThan(2 * v.handling.WHEEL_RADIUS);
      expect(v.handling.SUSPENSION_REST_LENGTH).toBeGreaterThan(0);
      // The wheel-spin cap is the top speed; a vehicle that can't turn its
      // wheels can't move, and one spinning this fast is sliding, not gripping.
      expect(v.handling.MAX_ANGULAR_VELOCITY).toBeGreaterThan(0.05);
      expect(v.handling.MAX_ANGULAR_VELOCITY).toBeLessThan(0.5);
      // Wheels light, body heavy — the reverse makes the bike a dumbbell.
      expect(v.handling.WHEEL_MASS).toBeLessThan(v.handling.CHASSIS_MASS / 2);
    }
  });
});

describe("isVehicleUnlocked", () => {
  it("unlocks a distance vehicle only once the distance is reached", () => {
    const byDistance = withUnlock({ kind: "distance", px: 60000 });
    expect(isVehicleUnlocked(byDistance, { totalDistance: 59999, mapsCompleted: 99 })).toBe(false);
    expect(isVehicleUnlocked(byDistance, { totalDistance: 60000, mapsCompleted: 0 })).toBe(true);
  });

  it("unlocks a maps-completed vehicle only once enough maps are finished", () => {
    const byMaps = withUnlock({ kind: "mapsCompleted", count: 3 });
    expect(isVehicleUnlocked(byMaps, { totalDistance: 1e9, mapsCompleted: 2 })).toBe(false);
    expect(isVehicleUnlocked(byMaps, { totalDistance: 0, mapsCompleted: 3 })).toBe(true);
  });
});

describe("describeUnlock", () => {
  it("reports progress toward a locked vehicle without exceeding the target", () => {
    const rocket = withUnlock({ kind: "distance", px: 480000 });
    const text = describeUnlock(rocket, { totalDistance: 1e9, mapsCompleted: 0 });
    // Progress shown is clamped to the requirement, not the raw total.
    expect(text).toContain("480k");
    expect(text).not.toContain("1000000k");
  });

  it("says starters are available immediately", () => {
    expect(describeUnlock(VEHICLES[0], FRESH)).toMatch(/start/i);
  });
});

describe("getVehicle", () => {
  it("falls back to the default for unknown or missing ids", () => {
    expect(getVehicle(undefined).id).toBe(DEFAULT_VEHICLE_ID);
    expect(getVehicle("does-not-exist").id).toBe(DEFAULT_VEHICLE_ID);
    expect(getVehicle("chopper").id).toBe("chopper");
  });
});
