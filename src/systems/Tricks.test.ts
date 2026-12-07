import { describe, expect, it } from "vitest";
import { DEFAULT_TRICK_CONFIG, TrickTracker, type TrickAward, type TrickFrame } from "./Tricks";

const cfg = DEFAULT_TRICK_CONFIG;
const DT = 1000 / 60;
const TURN = Math.PI * 2;

/** Drives the tracker through a scripted ride and collects everything it banks. */
class Rider {
  readonly tracker = new TrickTracker();
  readonly awards: TrickAward[] = [];
  angle = 0;

  private step(frame: Partial<TrickFrame>): void {
    this.awards.push(
      ...this.tracker.update({
        dtMs: DT,
        rearGrounded: true,
        frontGrounded: true,
        angle: this.angle,
        speed: 4,
        ...frame,
      })
    );
  }

  ride(ms: number, frame: Partial<TrickFrame> = {}): this {
    for (let t = 0; t < ms; t += DT) this.step(frame);
    return this;
  }

  /** Airborne for `ms`, rotating `turns` full turns (negative = backflip) evenly. */
  jump(ms: number, turns = 0): this {
    const frames = Math.ceil(ms / DT);
    const perFrame = (turns * TURN) / frames;
    for (let i = 0; i < frames; i++) {
      this.angle += perFrame;
      this.step({ rearGrounded: false, frontGrounded: false });
    }
    return this;
  }

  names(): string[] {
    return this.awards.map((a) => a.name);
  }
}

describe("TrickTracker — air", () => {
  it("banks a backflip once the landing has been survived", () => {
    const rider = new Rider().ride(200).jump(1200, -1);
    rider.ride(50);
    expect(rider.names()).not.toContain("Backflip"); // not yet confirmed
    rider.ride(cfg.confirmMs + 50);
    expect(rider.names()).toContain("Backflip");
  });

  it("names multiple rotations and pays more per flip for them", () => {
    const single = new Rider().ride(100).jump(1400, -1).ride(600);
    const double = new Rider().ride(100).jump(1400, -2).ride(600);
    expect(double.names()).toContain("Double Backflip");
    const pts = (r: Rider, n: string) => r.awards.find((a) => a.name === n)!.base;
    expect(pts(double, "Double Backflip")).toBeGreaterThan(2 * pts(single, "Backflip"));
  });

  it("tells frontflips from backflips by rotation direction", () => {
    const rider = new Rider().ride(100).jump(1400, 1).ride(600);
    expect(rider.names()).toContain("Frontflip");
    expect(rider.names()).not.toContain("Backflip");
  });

  it("counts a flip that lands a little short of a full turn", () => {
    const rider = new Rider().ride(100).jump(1400, -(1 - cfg.flipSlackTurns / 2)).ride(600);
    expect(rider.names()).toContain("Backflip");
  });

  it("does not count a half rotation", () => {
    const rider = new Rider().ride(100).jump(1400, -0.5).ride(600);
    expect(rider.names().some((n) => n.includes("flip"))).toBe(false);
  });

  it("pays nothing for a flip that ends in a crash", () => {
    const rider = new Rider().ride(100).jump(1400, -1).ride(100);
    rider.tracker.crash();
    rider.ride(1000);
    expect(rider.names()).toEqual([]);
    expect(rider.tracker.totalPoints).toBe(0);
  });

  it("awards Big Air and To The Moon by hang time", () => {
    expect(new Rider().ride(100).jump(cfg.bigAirMs + 100).ride(600).names()).toContain("Big Air");
    const moon = new Rider().ride(100).jump(cfg.moonAirMs + 100).ride(600).names();
    expect(moon).toContain("To The Moon");
    expect(moon).not.toContain("Big Air");
  });

  it("ignores a bump shorter than the airborne grace period", () => {
    const rider = new Rider().ride(100).jump(cfg.airborneGraceMs / 2).ride(600);
    expect(rider.names()).toEqual([]);
  });

  it("rewards a two-wheel landing after a flip with Soft Landing and Diamond Hands", () => {
    const rider = new Rider().ride(100).jump(1400, -1).ride(600);
    expect(rider.names()).toEqual(expect.arrayContaining(["Backflip", "Soft Landing", "Diamond Hands"]));
  });

  it("does not call a one-wheel landing soft", () => {
    const rider = new Rider().ride(100).jump(1400, -1);
    rider.ride(300, { frontGrounded: false }); // rear first, front stays up past the window
    rider.ride(600);
    expect(rider.names()).toContain("Backflip");
    expect(rider.names()).not.toContain("Soft Landing");
  });
});

describe("TrickTracker — ground", () => {
  it("banks a wheelie by its length once it ends", () => {
    const rider = new Rider().ride(100).ride(2000, { frontGrounded: false });
    expect(rider.awards).toHaveLength(0);
    rider.ride(600);
    expect(rider.names()[0]).toMatch(/^Wheelie 2\.\ds$/);
  });

  it("ignores a wheelie shorter than the minimum, or one done standing still", () => {
    expect(new Rider().ride(cfg.wheelieMinMs / 2, { frontGrounded: false }).ride(600).names()).toEqual([]);
    expect(new Rider().ride(2000, { frontGrounded: false, speed: 0 }).ride(600).names()).toEqual([]);
  });

  it("banks a stoppie", () => {
    const rider = new Rider().ride(cfg.stoppieMinMs + 300, { rearGrounded: false }).ride(600);
    expect(rider.names()[0]).toMatch(/^Stoppie/);
  });

  it("banks Bull Run for sustained speed", () => {
    const rider = new Rider().ride(cfg.bullRunMs + cfg.confirmMs + 100, { speed: cfg.bullRunSpeed + 1 });
    expect(rider.names()).toContain("Bull Run");
  });
});

describe("TrickTracker — streak", () => {
  it("raises the multiplier every STREAK_PER_LEVEL tricks, up to the cap", () => {
    const rider = new Rider();
    const multipliers: number[] = [];
    for (let i = 0; i < 12; i++) {
      rider.ride(100).jump(1400, -1).ride(600);
      multipliers.push(rider.awards[rider.awards.length - 1].multiplier);
    }
    expect(multipliers.slice(0, 4)).toEqual([1, 1, 2, 2]);
    expect(Math.max(...multipliers)).toBe(cfg.maxMultiplier);
  });

  it("gives every trick in one jump the same multiplier, and grows the streak once", () => {
    const rider = new Rider().ride(100).jump(1400, -1).ride(600);
    expect(new Set(rider.awards.map((a) => a.multiplier)).size).toBe(1);
    expect(rider.tracker.streak).toBe(1);
  });

  it("resets the streak on a crash", () => {
    const rider = new Rider();
    for (let i = 0; i < 4; i++) rider.ride(100).jump(1400, -1).ride(600);
    expect(rider.tracker.multiplier).toBeGreaterThan(1);
    rider.tracker.crash();
    expect(rider.tracker.multiplier).toBe(1);
  });

  it("does not count the respawn's snap upright as rotation", () => {
    const rider = new Rider().ride(100);
    rider.angle = 2.5;
    rider.ride(50);
    rider.tracker.crash();
    rider.angle = 0; // respawn
    rider.jump(1400, 0).ride(600);
    expect(rider.names().some((n) => n.includes("flip"))).toBe(false);
  });

  it("keeps a running total of banked points and the best single trick", () => {
    const rider = new Rider().ride(100).jump(1400, -1).ride(600).jump(1400, -2).ride(600);
    const sum = rider.awards.reduce((acc, a) => acc + a.points, 0);
    expect(rider.tracker.totalPoints).toBe(sum);
    expect(rider.tracker.best?.name).toBe("Double Backflip");
    expect(rider.tracker.count).toBe(rider.awards.length);
  });
});
