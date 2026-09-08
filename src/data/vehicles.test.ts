import { describe, expect, it } from "vitest";
import {
  DEFAULT_VEHICLE_ID,
  VEHICLES,
  describeUnlock,
  getVehicle,
  isVehicleUnlocked,
  type UnlockProgress,
} from "./vehicles";

const FRESH: UnlockProgress = { totalDistance: 0, mapsCompleted: 0 };

describe("VEHICLES", () => {
  it("has unique ids and a default that exists", () => {
    expect(new Set(VEHICLES.map((v) => v.id)).size).toBe(VEHICLES.length);
    expect(VEHICLES.some((v) => v.id === DEFAULT_VEHICLE_ID)).toBe(true);
  });

  it("gives a brand-new player exactly three rides to choose from", () => {
    const starters = VEHICLES.filter((v) => isVehicleUnlocked(v, FRESH));
    expect(starters).toHaveLength(3);
    expect(starters.map((v) => v.id)).toContain(DEFAULT_VEHICLE_ID);
  });

  it("locks the rest behind progress", () => {
    const locked = VEHICLES.filter((v) => !isVehicleUnlocked(v, FRESH));
    expect(locked).toHaveLength(5);
  });

  it("actually differentiates handling rather than just recolouring", () => {
    const torques = new Set(VEHICLES.map((v) => v.handling.MOTOR_TORQUE));
    const air = new Set(VEHICLES.map((v) => v.handling.AIR_ROTATION_TORQUE));
    const wheels = new Set(VEHICLES.map((v) => v.handling.WHEEL_RADIUS));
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
      expect(v.handling.SUSPENSION_STIFFNESS).toBeGreaterThan(0);
      expect(v.handling.SUSPENSION_STIFFNESS).toBeLessThanOrEqual(1);
    }
  });
});

describe("isVehicleUnlocked", () => {
  it("unlocks a distance vehicle only once the distance is reached", () => {
    const scrambler = VEHICLES.find((v) => v.id === "scrambler")!;
    expect(isVehicleUnlocked(scrambler, { totalDistance: 59999, mapsCompleted: 99 })).toBe(false);
    expect(isVehicleUnlocked(scrambler, { totalDistance: 60000, mapsCompleted: 0 })).toBe(true);
  });

  it("unlocks a maps-completed vehicle only once enough maps are finished", () => {
    const trials = VEHICLES.find((v) => v.id === "trials")!;
    expect(isVehicleUnlocked(trials, { totalDistance: 1e9, mapsCompleted: 2 })).toBe(false);
    expect(isVehicleUnlocked(trials, { totalDistance: 0, mapsCompleted: 3 })).toBe(true);
  });
});

describe("describeUnlock", () => {
  it("reports progress toward a locked vehicle without exceeding the target", () => {
    const rocket = VEHICLES.find((v) => v.id === "rocket-sled")!;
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
