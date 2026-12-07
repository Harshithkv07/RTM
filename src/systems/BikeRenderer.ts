import Phaser from "phaser";
import { TUNING } from "../config/tuning";
import type { Bike } from "./Bike";
import type { BikeStyle, Vehicle, VehicleColors } from "../data/vehicles";

type Graphics = Phaser.GameObjects.Graphics;
type P = { x: number; y: number };

const COLORS = {
  tyre: 0x14161c,
  tyreTread: 0x0b0d11,
  hub: 0x9aa3b2,
  spoke: 0x6f7787,
  fork: 0xb9c0cc,
  chrome: 0xd9dde3,
  swingarm: 0x8f97a6,
  frameTube: 0x4a515e,
  engine: 0x3a414f,
  engineFin: 0x555d6b,
  exhaust: 0xa8b0bd,
  seat: 0x15181f,
  spring: 0xf2c14e,
  goldFork: 0xd4a53a,
  glass: 0x8fd0ff,
  lamp: 0xfff4c2,
  crate: 0x8b5a2b,
  crateSlat: 0x6b4420,
  flameOuter: 0xff7a1a,
  flameInner: 0xffe066,
  helmetStripe: 0xf5f5f0,
  visor: 0x121821,
};

/** A tiny critically-damped-ish spring driving one wheel's visual squash. */
interface Spring {
  compression: number;
  velocity: number;
}

/**
 * Visual-only suspension travel. The physics axle is rigidly pinned with zero
 * travel (see Bike.ts — that's deliberate, a soft constraint there pendulums
 * or fights itself), so a real bump/landing produces no physical compression
 * signal to read. This fakes it: each wheel's OWN vertical screen position is
 * watched frame to frame, a fast up-jolt (hitting a bump, or a landing being
 * arrested) is fed into a little spring, and the wheel is drawn retracted
 * toward the frame by the spring's current value, easing back out after. Purely
 * cosmetic — nothing here feeds back into Bike/Matter.
 */
const SUSPENSION = {
  MAX_COMPRESS_PX: 15,
  MAX_DROOP_PX: -4,
  JOLT_GAIN: 0.85,
  STIFFNESS: 0.05,
  DAMPING: 0.8,
  SMOOTHING: 0.2,
};

/** Speed (px/step) at which the rocket's exhaust flame is at full length. */
const FULL_THROTTLE_SPEED = 8;

/**
 * Garage preview framing, in bike-local px: wide enough for the Chopper and
 * Hauler, tall enough for the standing Trials rider's helmet.
 */
const PREVIEW_VIEW = { minX: -170, maxX: 170, minY: -140, maxY: 125 };

function stepSpring(spring: Spring, jolt: number, dt: number): number {
  spring.velocity += jolt * SUSPENSION.JOLT_GAIN;
  spring.velocity -= spring.compression * SUSPENSION.STIFFNESS * dt;
  spring.velocity *= Math.pow(SUSPENSION.DAMPING, dt);
  spring.compression = Phaser.Math.Clamp(
    spring.compression + spring.velocity * dt,
    SUSPENSION.MAX_DROOP_PX,
    SUSPENSION.MAX_COMPRESS_PX
  );
  return spring.compression;
}

/** Everything needed to draw one frame of a bike, in world space. */
interface DrawState {
  x: number;
  y: number;
  angle: number;
  /** Wheel rotation relative to the frame. */
  rearSpin: number;
  frontSpin: number;
  rearCompress: number;
  frontCompress: number;
  /** -1..1: back when the nose lifts, forward under power. */
  lean: number;
  /** 0..1, drives the rocket's flame. */
  throttle: number;
  /** 0..1 random-ish jitter for flame flicker. */
  flicker: number;
}

/** Frame-local geometry shared by every style. x forward, y down, origin at the frame centre. */
interface FrameCtx {
  g: Graphics;
  colors: VehicleColors;
  half: number;
  radius: number;
  /** Axle height at rest; frame parts that don't travel hang off this. */
  axleY: number;
  /** Axle heights after visual suspension compression. */
  ry: number;
  fy: number;
  throttle: number;
  flicker: number;
}

interface RiderPose {
  hip: P;
  hand: P;
  peg: P;
  /** Hip-to-shoulder length. */
  torso: number;
  /** Torso angle forward of vertical, radians (negative leans back). */
  tilt: number;
  /** How far the knee pushes ahead of the hip-peg midpoint. */
  knee: number;
  /** Inside a canopy: only the helmet shows, at `hip`. */
  cockpit?: boolean;
}

type WheelRim = "spoke" | "wire" | "mag" | "disc" | "fat";
type WheelTread = "street" | "knobby" | "block" | "slick" | "fat";

interface StyleDef {
  rim: WheelRim;
  tread: WheelTread;
  /** Draws frame and bodywork behind the rider, and says where the rider goes. */
  body(c: FrameCtx): RiderPose;
  /** Anything that sits in front of the rider (windscreens, canopies). */
  front?(c: FrameCtx): void;
}

// ---------- drawing helpers ----------

function line(g: Graphics, width: number, color: number, a: P, b: P, alpha = 1): void {
  g.lineStyle(width, color, alpha);
  g.lineBetween(a.x, a.y, b.x, b.y);
}

function polyline(g: Graphics, width: number, color: number, pts: P[]): void {
  g.lineStyle(width, color, 1);
  g.beginPath();
  g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
  g.strokePath();
}

function poly(g: Graphics, color: number, pts: P[], edge?: number, alpha = 1): void {
  g.fillStyle(color, alpha);
  g.beginPath();
  g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
  g.closePath();
  g.fillPath();
  if (edge !== undefined) {
    g.lineStyle(3, edge, 1);
    g.strokePath();
  }
}

/** An arc stroke centred on (cx, cy); angles in radians, y-down (so -PI/2 is straight up). */
function arc(g: Graphics, width: number, color: number, cx: number, cy: number, r: number, from: number, to: number): void {
  g.lineStyle(width, color, 1);
  g.beginPath();
  g.arc(cx, cy, r, from, to, false);
  g.strokePath();
}

const lerp = (a: P, b: P, t: number): P => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

// ---------- the eight silhouettes ----------

const STYLES: Record<BikeStyle, StyleDef> = {
  /** The original street bike — unchanged from the design the user signed off on. */
  standard: {
    rim: "spoke",
    tread: "street",
    body({ g, colors, half: h, axleY, ry, fy }) {
      line(g, 9, COLORS.swingarm, { x: -h * 0.25, y: ry - 26 }, { x: -h, y: ry });
      line(g, 7, COLORS.fork, { x: h * 0.5, y: -6 }, { x: h, y: fy });
      line(g, 4, 0x6e7686, { x: h * 0.5, y: -6 }, { x: h * 0.72, y: fy * 0.45 });

      g.fillStyle(COLORS.engine, 1);
      g.fillRoundedRect(-30, axleY - 54, 62, 40, 6);
      for (let i = 0; i < 3; i++) line(g, 2, COLORS.engineFin, { x: -26, y: axleY - 48 + i * 9 }, { x: 28, y: axleY - 48 + i * 9 });

      line(g, 6, COLORS.exhaust, { x: 10, y: axleY - 20 }, { x: -h * 0.85, y: axleY - 8 });

      poly(
        g,
        colors.chassis,
        [
          { x: -h * 0.95, y: -6 },
          { x: -h * 0.5, y: -14 },
          { x: -4, y: -12 },
          { x: 24, y: -18 },
          { x: h * 0.6, y: -6 },
          { x: h * 0.5, y: 8 },
          { x: -20, y: 12 },
          { x: -h * 0.92, y: 6 },
        ],
        colors.chassisEdge
      );
      g.fillStyle(0xffffff, 0.16);
      g.fillRoundedRect(2, -14, 26, 6, 3);

      g.fillStyle(COLORS.seat, 1);
      g.fillRoundedRect(-h * 0.95, -17, 46, 10, 4);

      line(g, 5, COLORS.fork, { x: h * 0.52, y: -6 }, { x: h * 0.6, y: -30 });
      line(g, 6, 0x2b3038, { x: h * 0.44, y: -30 }, { x: h * 0.76, y: -32 });

      return { hip: { x: -h * 0.5, y: -20 }, hand: { x: h * 0.56, y: -30 }, peg: { x: -4, y: ry - 30 }, torso: 43, tilt: 0.59, knee: 17 };
    },
  },

  /** Tall, skinny motocrosser: beak fender, swept-up tail, high pipe, rider in attack stance. */
  motocross: {
    rim: "wire",
    tread: "knobby",
    body({ g, colors, half: h, ry, fy }) {
      const head = { x: h * 0.42, y: -34 };
      line(g, 8, COLORS.swingarm, { x: -h * 0.15, y: ry - 40 }, { x: -h, y: ry });
      line(g, 6, COLORS.spring, { x: -h * 0.2, y: -14 }, { x: -h * 0.45, y: ry - 36 });
      line(g, 9, COLORS.fork, head, { x: h, y: fy });
      line(g, 5, COLORS.goldFork, lerp(head, { x: h, y: fy }, 0.55), { x: h, y: fy });

      polyline(g, 5, COLORS.frameTube, [head, { x: -h * 0.05, y: 8 }, { x: -h * 0.15, y: ry - 40 }]);

      g.fillStyle(COLORS.engine, 1);
      g.fillRoundedRect(-h * 0.2, -2, 42, 30, 6);
      line(g, 2, COLORS.engineFin, { x: -h * 0.15, y: 8 }, { x: -h * 0.15 + 34, y: 8 });

      polyline(g, 6, COLORS.exhaust, [
        { x: h * 0.12, y: 16 },
        { x: -h * 0.02, y: -4 },
        { x: -h * 0.6, y: -24 },
        { x: -h * 0.98, y: -28 },
      ]);

      // Swept-up rear fender / side panel.
      poly(g, colors.chassis, [
        { x: -h * 0.2, y: -26 },
        { x: -h * 1.28, y: -40 },
        { x: -h * 1.22, y: -30 },
        { x: -h * 0.35, y: -12 },
      ], colors.chassisEdge);
      // Tank and radiator shrouds.
      poly(g, colors.chassis, [
        { x: -h * 0.15, y: -28 },
        { x: h * 0.35, y: -34 },
        { x: h * 0.52, y: -20 },
        { x: h * 0.3, y: -6 },
        { x: -h * 0.05, y: -10 },
      ], colors.chassisEdge);
      g.fillStyle(COLORS.seat, 1);
      g.fillRoundedRect(-h * 0.8, -36, h * 0.95, 8, 3);

      // High "beak" front fender, well clear of the tyre.
      poly(g, colors.chassis, [
        { x: h * 0.6, y: -26 },
        { x: h * 1.3, y: -34 },
        { x: h * 1.24, y: -24 },
        { x: h * 0.7, y: -16 },
      ], colors.chassisEdge);
      // Number plate.
      g.fillStyle(0xf5f5f0, 1);
      g.fillRoundedRect(h * 0.46, -52, 18, 22, 5);
      line(g, 3, colors.chassis, { x: h * 0.46 + 9, y: -47 }, { x: h * 0.46 + 9, y: -35 });

      line(g, 5, COLORS.fork, head, { x: h * 0.38, y: -56 });
      line(g, 6, 0x2b3038, { x: h * 0.26, y: -56 }, { x: h * 0.52, y: -58 });

      return { hip: { x: -h * 0.2, y: -42 }, hand: { x: h * 0.4, y: -57 }, peg: { x: -h * 0.05, y: ry - 34 }, torso: 40, tilt: 0.9, knee: 22 };
    },
  },

  /** Long, low, raked-out chopper: V-twin, sissy bar, ape hangers, feet-forward rider. */
  chopper: {
    rim: "wire",
    tread: "street",
    body({ g, colors, half: h, radius: r, ry, fy }) {
      const head = { x: h * 0.45, y: -40 };
      arc(g, 8, colors.chassis, -h, ry, r + 7, Math.PI * 1.02, Math.PI * 1.7);
      arc(g, 6, colors.chassis, h, fy, r + 6, Math.PI * 1.25, Math.PI * 1.75);

      line(g, 7, COLORS.chrome, head, { x: h, y: fy });
      line(g, 3, COLORS.fork, { x: head.x + 5, y: head.y + 2 }, { x: h + 3, y: fy - 4 });

      polyline(g, 6, COLORS.frameTube, [head, { x: -h * 0.2, y: -10 }, { x: -h, y: ry }]);
      polyline(g, 6, COLORS.frameTube, [head, { x: h * 0.3, y: 14 }, { x: -h * 0.4, y: 16 }, { x: -h, y: ry }]);

      // V-twin: crankcase plus two cylinders splayed front and back.
      g.fillStyle(COLORS.engine, 1);
      g.fillCircle(0, 14, 15);
      poly(g, COLORS.engine, [{ x: 4, y: 6 }, { x: 22, y: -12 }, { x: 36, y: -4 }, { x: 16, y: 16 }]);
      poly(g, COLORS.engine, [{ x: -4, y: 6 }, { x: -22, y: -12 }, { x: -36, y: -4 }, { x: -16, y: 16 }]);
      for (let i = 0; i < 3; i++) {
        line(g, 2, COLORS.engineFin, { x: 12 + i * 6, y: -2 - i * 5 }, { x: 22 + i * 6, y: 6 - i * 5 });
        line(g, 2, COLORS.engineFin, { x: -12 - i * 6, y: -2 - i * 5 }, { x: -22 - i * 6, y: 6 - i * 5 });
      }

      line(g, 5, COLORS.chrome, { x: h * 0.18, y: 20 }, { x: -h * 1.08, y: ry - 12 });
      line(g, 5, COLORS.chrome, { x: h * 0.1, y: 26 }, { x: -h * 1.08, y: ry - 4 });

      // Teardrop tank high on the backbone.
      poly(g, colors.chassis, [
        { x: h * 0.02, y: -24 },
        { x: h * 0.25, y: -38 },
        { x: h * 0.44, y: -34 },
        { x: h * 0.34, y: -20 },
        { x: h * 0.05, y: -14 },
      ], colors.chassisEdge);

      // Low seat and sissy bar.
      poly(g, COLORS.seat, [
        { x: -h * 0.62, y: -14 },
        { x: -h * 0.48, y: -8 },
        { x: -h * 0.05, y: -8 },
        { x: -h * 0.05, y: -2 },
        { x: -h * 0.6, y: -2 },
      ]);
      line(g, 4, COLORS.chrome, { x: -h * 0.58, y: -8 }, { x: -h * 0.66, y: -62 });
      g.fillStyle(COLORS.seat, 1);
      g.fillRoundedRect(-h * 0.72, -64, 14, 20, 4);

      // Ape hangers.
      polyline(g, 4, COLORS.chrome, [head, { x: h * 0.4, y: -78 }, { x: h * 0.24, y: -74 }]);

      return { hip: { x: -h * 0.38, y: -14 }, hand: { x: h * 0.25, y: -72 }, peg: { x: h * 0.42, y: ry - 26 }, torso: 44, tilt: -0.22, knee: 8 };
    },
  },

  /** Retro scrambler: round headlight, bench seat, twin shocks, high pipe with heat shield. */
  scrambler: {
    rim: "wire",
    tread: "block",
    body({ g, colors, half: h, ry, fy }) {
      const head = { x: h * 0.5, y: -16 };
      line(g, 8, COLORS.swingarm, { x: -h * 0.1, y: ry - 44 }, { x: -h, y: ry });
      line(g, 7, COLORS.chrome, { x: -h * 0.55, y: -14 }, { x: -h * 0.95, y: ry - 10 });
      line(g, 3, COLORS.frameTube, { x: -h * 0.6, y: -6 }, { x: -h * 0.9, y: ry - 18 });

      line(g, 8, COLORS.fork, head, { x: h, y: fy });
      line(g, 12, 0x1c1f26, lerp(head, { x: h, y: fy }, 0.5), lerp(head, { x: h, y: fy }, 0.8));

      polyline(g, 5, COLORS.frameTube, [head, { x: h * 0.1, y: ry - 40 }, { x: -h * 0.1, y: ry - 44 }]);

      g.fillStyle(COLORS.engine, 1);
      g.fillRoundedRect(-h * 0.25, ry - 70, 56, 32, 5);
      for (let i = 0; i < 4; i++) line(g, 2, COLORS.engineFin, { x: -h * 0.18 + i * 10, y: ry - 66 }, { x: -h * 0.18 + i * 10, y: ry - 44 });

      polyline(g, 6, COLORS.chrome, [{ x: h * 0.18, y: ry - 52 }, { x: -h * 0.2, y: -18 }, { x: -h * 1.02, y: -26 }]);
      line(g, 9, 0x2a2e36, { x: -h * 0.35, y: -19 }, { x: -h * 0.75, y: -23 });

      poly(g, colors.chassis, [
        { x: -h * 0.15, y: -24 },
        { x: h * 0.08, y: -36 },
        { x: h * 0.45, y: -32 },
        { x: h * 0.5, y: -18 },
        { x: -h * 0.1, y: -12 },
      ], colors.chassisEdge);
      line(g, 3, 0xf5f5f0, { x: -h * 0.05, y: -24 }, { x: h * 0.44, y: -26 });

      g.fillStyle(COLORS.seat, 1);
      g.fillRoundedRect(-h * 0.92, -32, h * 0.82, 10, 3);
      for (let i = 1; i < 5; i++) line(g, 1, 0x2c3038, { x: -h * 0.92 + i * h * 0.16, y: -31 }, { x: -h * 0.92 + i * h * 0.16, y: -23 });

      g.fillStyle(COLORS.chrome, 1);
      g.fillCircle(h * 0.64, -26, 11);
      g.fillStyle(COLORS.lamp, 1);
      g.fillCircle(h * 0.66, -26, 7);

      line(g, 5, COLORS.fork, head, { x: h * 0.46, y: -44 });
      line(g, 6, 0x2b3038, { x: h * 0.34, y: -45 }, { x: h * 0.58, y: -45 });

      return { hip: { x: -h * 0.42, y: -34 }, hand: { x: h * 0.42, y: -44 }, peg: { x: -h * 0.05, y: ry - 38 }, torso: 44, tilt: 0.35, knee: 16 };
    },
  },

  /** Trials bike: bare aluminium spars, no seat to speak of, rider standing on the pegs. */
  trials: {
    rim: "wire",
    tread: "block",
    body({ g, colors, half: h, radius: r, ry, fy }) {
      const head = { x: h * 0.45, y: -30 };
      arc(g, 5, colors.chassis, h, fy, r + 5, Math.PI * 1.2, Math.PI * 1.65);
      line(g, 8, COLORS.swingarm, { x: -h * 0.1, y: ry - 36 }, { x: -h, y: ry });
      line(g, 6, COLORS.spring, { x: -h * 0.1, y: -8 }, { x: -h * 0.45, y: ry - 34 });
      line(g, 7, COLORS.fork, head, { x: h, y: fy });

      polyline(g, 6, 0xcfd5de, [head, { x: -h * 0.3, y: -6 }, { x: -h * 0.15, y: ry - 36 }, { x: h * 0.25, y: ry - 36 }, head]);

      g.fillStyle(COLORS.engine, 1);
      g.fillRoundedRect(-h * 0.15, ry - 62, 34, 24, 4);
      g.fillStyle(0x2a2e36, 1);
      g.fillRoundedRect(-h * 0.25, ry - 38, h * 0.65, 7, 3);

      poly(g, colors.chassis, [
        { x: -h * 0.3, y: -10 },
        { x: -h * 1.12, y: -24 },
        { x: -h * 1.06, y: -15 },
        { x: -h * 0.35, y: -2 },
      ], colors.chassisEdge);
      poly(g, colors.chassis, [
        { x: h * 0.02, y: -22 },
        { x: h * 0.34, y: -30 },
        { x: h * 0.42, y: -20 },
        { x: h * 0.08, y: -14 },
      ], colors.chassisEdge);
      g.fillStyle(COLORS.seat, 1);
      g.fillRoundedRect(-h * 0.5, -18, 22, 6, 2);

      line(g, 5, COLORS.fork, head, { x: h * 0.4, y: -60 });
      line(g, 6, 0x2b3038, { x: h * 0.28, y: -60 }, { x: h * 0.54, y: -62 });

      return { hip: { x: -h * 0.12, y: -60 }, hand: { x: h * 0.42, y: -61 }, peg: { x: -h * 0.05, y: ry - 34 }, torso: 38, tilt: 0.55, knee: 20 };
    },
  },

  /** Faired superbike: full bodywork, tinted screen, raised tail, rider tucked flat. */
  sport: {
    rim: "mag",
    tread: "slick",
    body({ g, colors, half: h, ry, fy }) {
      line(g, 10, 0x2a2e36, { x: -h * 0.05, y: ry - 34 }, { x: -h, y: ry });
      line(g, 8, COLORS.goldFork, { x: h * 0.55, y: -20 }, { x: h, y: fy });
      line(g, 4, COLORS.fork, { x: h * 0.55, y: -20 }, { x: h * 0.8, y: fy * 0.5 });

      g.fillStyle(COLORS.exhaust, 1);
      g.fillRoundedRect(-h * 1.02, -24, 20, 7, 3);

      poly(g, colors.chassis, [
        { x: -h * 0.2, y: -20 },
        { x: -h * 1.12, y: -34 },
        { x: -h * 1.06, y: -24 },
        { x: -h * 0.25, y: -4 },
      ], colors.chassisEdge);
      poly(g, colors.chassis, [
        { x: h * 1.06, y: -8 },
        { x: h * 0.88, y: -22 },
        { x: h * 0.55, y: -28 },
        { x: h * 0.3, y: -20 },
        { x: h * 0.02, y: -8 },
        { x: -h * 0.05, y: 22 },
        { x: h * 0.45, y: 26 },
        { x: h * 0.82, y: 8 },
      ], colors.chassisEdge);
      line(g, 4, 0xf5f5f0, { x: h * 0.1, y: 12 }, { x: h * 0.85, y: -6 });
      g.fillStyle(COLORS.lamp, 1);
      g.fillRoundedRect(h * 0.82, -14, 12, 5, 2);

      g.fillStyle(COLORS.seat, 1);
      g.fillRoundedRect(-h * 0.58, -26, h * 0.38, 7, 3);
      line(g, 5, 0x2b3038, { x: h * 0.55, y: -26 }, { x: h * 0.45, y: -28 });

      return { hip: { x: -h * 0.36, y: -30 }, hand: { x: h * 0.5, y: -26 }, peg: { x: -h * 0.22, y: ry - 34 }, torso: 42, tilt: 1.2, knee: 24 };
    },
    front({ g, half: h }) {
      poly(g, COLORS.glass, [
        { x: h * 0.55, y: -28 },
        { x: h * 0.84, y: -24 },
        { x: h * 0.66, y: -44 },
        { x: h * 0.5, y: -40 },
      ], undefined, 0.45);
    },
  },

  /** Heavy adventure hauler: fat tyres, big fenders, cargo crate on the rack. */
  hauler: {
    rim: "fat",
    tread: "fat",
    body({ g, colors, half: h, radius: r, axleY, ry, fy }) {
      arc(g, 11, colors.chassis, -h, ry, r + 10, Math.PI * 1.02, Math.PI * 1.75);
      arc(g, 11, colors.chassis, h, fy, r + 10, Math.PI * 1.22, Math.PI * 1.9);

      line(g, 13, COLORS.swingarm, { x: -h * 0.1, y: ry - 50 }, { x: -h, y: ry });
      line(g, 13, 0x2a2e36, { x: h * 0.5, y: -22 }, { x: h, y: fy });
      line(g, 5, COLORS.chrome, { x: h * 0.5, y: -22 }, { x: h * 0.8, y: fy * 0.6 });

      poly(g, colors.chassis, [
        { x: -h * 0.5, y: -30 },
        { x: h * 0.45, y: -36 },
        { x: h * 0.6, y: -20 },
        { x: h * 0.42, y: axleY - 50 },
        { x: -h * 0.35, y: axleY - 50 },
        { x: -h * 0.55, y: -10 },
      ], colors.chassisEdge);
      g.fillStyle(COLORS.engine, 1);
      g.fillRoundedRect(-h * 0.32, axleY - 58, h * 0.62, 28, 6);
      for (let i = 0; i < 5; i++) line(g, 2, COLORS.engineFin, { x: -h * 0.28 + i * 12, y: axleY - 54 }, { x: -h * 0.28 + i * 12, y: axleY - 34 });
      polyline(g, 4, COLORS.chrome, [{ x: h * 0.3, y: -34 }, { x: h * 0.62, y: -4 }, { x: h * 0.44, y: axleY - 46 }]);

      line(g, 4, COLORS.chrome, { x: -h * 0.52, y: -36 }, { x: -h * 1.08, y: -36 });
      g.fillStyle(COLORS.crate, 1);
      g.fillRoundedRect(-h * 1.05, -66, h * 0.46, 30, 3);
      for (let i = 1; i < 3; i++) line(g, 2, COLORS.crateSlat, { x: -h * 1.05, y: -66 + i * 10 }, { x: -h * 0.59, y: -66 + i * 10 });
      line(g, 3, 0x1c1f26, { x: -h * 0.82, y: -67 }, { x: -h * 0.82, y: -36 });

      g.fillStyle(COLORS.seat, 1);
      g.fillRoundedRect(-h * 0.58, -42, h * 0.58, 11, 4);

      g.fillStyle(0x1c1f26, 1);
      g.fillRect(h * 0.56, -42, 18, 18);
      g.fillStyle(COLORS.lamp, 1);
      g.fillRect(h * 0.56 + 3, -39, 12, 12);

      line(g, 5, COLORS.fork, { x: h * 0.5, y: -22 }, { x: h * 0.45, y: -54 });
      line(g, 6, 0x2b3038, { x: h * 0.3, y: -54 }, { x: h * 0.6, y: -55 });

      return { hip: { x: -h * 0.3, y: -44 }, hand: { x: h * 0.44, y: -54 }, peg: { x: -h * 0.05, y: ry - 50 }, torso: 44, tilt: 0.25, knee: 16 };
    },
  },

  /** Rocket sled: a bullet with wheels, rider buried in a canopy, flame that grows with speed. */
  rocket: {
    rim: "disc",
    tread: "slick",
    body({ g, colors, half: h, ry, fy, throttle, flicker }) {
      const nozzleX = -h * 1.2;
      if (throttle > 0.02) {
        const len = 18 + 60 * throttle * (0.8 + 0.4 * flicker);
        poly(g, COLORS.flameOuter, [{ x: nozzleX, y: -8 }, { x: nozzleX - len, y: 1 }, { x: nozzleX, y: 10 }]);
        poly(g, COLORS.flameInner, [{ x: nozzleX, y: -3 }, { x: nozzleX - len * 0.55, y: 1 }, { x: nozzleX, y: 5 }]);
      }

      line(g, 6, COLORS.swingarm, { x: -h * 0.7, y: 10 }, { x: -h, y: ry });
      line(g, 6, COLORS.swingarm, { x: h * 0.7, y: 10 }, { x: h, y: fy });

      poly(g, colors.chassisEdge, [{ x: -h * 0.75, y: -20 }, { x: -h * 1.22, y: -52 }, { x: -h * 1.05, y: -16 }]);

      g.fillStyle(0x2a2e36, 1);
      g.fillRoundedRect(nozzleX, -9, 16, 20, 4);

      poly(g, colors.chassis, [
        { x: h * 1.38, y: 2 },
        { x: h * 1.15, y: -10 },
        { x: h * 0.8, y: -20 },
        { x: h * 0.2, y: -27 },
        { x: -h * 0.5, y: -25 },
        { x: -h * 1.05, y: -16 },
        { x: -h * 1.12, y: 0 },
        { x: -h * 1.05, y: 12 },
        { x: -h * 0.5, y: 18 },
        { x: h * 0.4, y: 18 },
        { x: h * 1.05, y: 12 },
      ], colors.chassisEdge);
      line(g, 4, 0x111111, { x: -h * 0.9, y: 4 }, { x: h * 1.1, y: 4 });
      for (let i = 0; i < 6; i++) {
        g.fillStyle(i % 2 === 0 ? 0x111111 : 0xf5f5f0, 1);
        g.fillRect(-h * 0.9 + i * 10, 6, 10, 6);
      }

      return { hip: { x: h * 0.28, y: -34 }, hand: { x: 0, y: 0 }, peg: { x: 0, y: 0 }, torso: 0, tilt: 0, knee: 0, cockpit: true };
    },
    front({ g, half: h }) {
      g.fillStyle(COLORS.glass, 0.4);
      g.fillEllipse(h * 0.28, -28, h * 0.62, 30);
      g.lineStyle(2, 0xffffff, 0.5);
      g.strokeEllipse(h * 0.28, -28, h * 0.62, 30);
    },
  },
};

// ---------- wheels and rider ----------

function drawWheel(g: Graphics, style: StyleDef, x: number, y: number, radius: number, spin: number, rimColor: number): void {
  g.save();
  g.translateCanvas(x, y);
  g.rotateCanvas(spin);

  g.fillStyle(COLORS.tyre, 1);
  g.fillCircle(0, 0, radius);

  g.fillStyle(COLORS.tyreTread, 1);
  switch (style.tread) {
    case "knobby":
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        g.fillRect(Math.cos(a) * radius - 3, Math.sin(a) * radius - 3, 6, 6);
      }
      break;
    case "block":
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        g.fillRect(Math.cos(a) * (radius - 3) - 2.5, Math.sin(a) * (radius - 3) - 2.5, 5, 5);
      }
      break;
    case "fat":
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        g.fillRect(Math.cos(a) * (radius - 6) - 3.5, Math.sin(a) * (radius - 6) - 3.5, 7, 7);
      }
      break;
    case "slick":
      g.lineStyle(1, 0x2a2e36, 1);
      g.strokeCircle(0, 0, radius - 3);
      break;
    case "street":
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        g.fillRect(Math.cos(a) * (radius - 5) - 2, Math.sin(a) * (radius - 5) - 2, 5, 5);
      }
      break;
  }

  const inner = style.rim === "fat" ? radius * 0.5 : radius * 0.64;
  g.fillStyle(0x23272f, 1);
  g.fillCircle(0, 0, inner);
  switch (style.rim) {
    case "spoke":
      g.lineStyle(2, COLORS.spoke, 1);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI;
        g.lineBetween(Math.cos(a) * inner * 0.9, Math.sin(a) * inner * 0.9, -Math.cos(a) * inner * 0.9, -Math.sin(a) * inner * 0.9);
      }
      break;
    case "wire":
      g.lineStyle(1, COLORS.fork, 1);
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        const b = a + (i % 2 === 0 ? 0.5 : -0.5);
        g.lineBetween(Math.cos(a) * inner * 0.2, Math.sin(a) * inner * 0.2, Math.cos(b) * inner, Math.sin(b) * inner);
      }
      break;
    case "mag":
      g.lineStyle(5, COLORS.fork, 1);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        g.lineBetween(0, 0, Math.cos(a) * inner * 0.92, Math.sin(a) * inner * 0.92);
      }
      break;
    case "disc":
      g.fillStyle(rimColor, 1);
      g.fillCircle(0, 0, inner * 0.92);
      g.fillStyle(0x23272f, 1);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        g.fillCircle(Math.cos(a) * inner * 0.55, Math.sin(a) * inner * 0.55, inner * 0.14);
      }
      break;
    case "fat":
      g.fillStyle(COLORS.fork, 1);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        g.fillCircle(Math.cos(a) * inner * 0.6, Math.sin(a) * inner * 0.6, 2.5);
      }
      break;
  }
  g.fillStyle(COLORS.hub, 1);
  g.fillCircle(0, 0, radius * 0.17);
  g.lineStyle(3, rimColor, 1);
  g.strokeCircle(0, 0, inner);

  g.restore();
}

function drawHelmet(g: Graphics, colors: VehicleColors, head: P, headR: number): void {
  g.fillStyle(colors.chassis, 1);
  g.fillCircle(head.x, head.y, headR);
  g.fillStyle(COLORS.helmetStripe, 1);
  g.fillRoundedRect(head.x - headR * 0.8, head.y - headR * 0.75, headR * 1.6, 4, 2);
  g.fillStyle(COLORS.visor, 1);
  g.beginPath();
  g.arc(head.x, head.y, headR * 0.92, -0.5, 0.75);
  g.lineTo(head.x, head.y);
  g.closePath();
  g.fillPath();
}

function drawRider(g: Graphics, colors: VehicleColors, pose: RiderPose, lean: number): void {
  const headR = TUNING.BIKE.HEAD_RADIUS * 0.8;
  if (pose.cockpit) {
    drawHelmet(g, colors, pose.hip, headR * 0.7);
    return;
  }

  const hip = { x: pose.hip.x + lean * 5, y: pose.hip.y - lean * 2 };
  const tilt = pose.tilt + lean * 0.22;
  const shoulder = { x: hip.x + Math.sin(tilt) * pose.torso, y: hip.y - Math.cos(tilt) * pose.torso };
  const mid = lerp(hip, pose.peg, 0.5);
  const knee = { x: mid.x + pose.knee, y: mid.y - pose.knee * 0.3 };
  const elbow = { x: (shoulder.x + pose.hand.x) / 2 + 3, y: (shoulder.y + pose.hand.y) / 2 + 9 };

  line(g, 13, colors.torso, hip, knee);
  line(g, 13, colors.torso, knee, pose.peg);
  g.fillStyle(0x15181f, 1);
  g.fillRoundedRect(pose.peg.x - 10, pose.peg.y - 4, 20, 9, 3);

  line(g, 18, colors.torso, hip, shoulder);
  g.fillStyle(colors.torso, 1);
  g.fillCircle(shoulder.x, shoulder.y, 10);

  line(g, 9, colors.torso, shoulder, elbow);
  line(g, 9, colors.torso, elbow, pose.hand);
  g.fillStyle(0x15181f, 1);
  g.fillCircle(pose.hand.x, pose.hand.y, 5);

  // A tucked rider's head sits ahead of and lower than the shoulders.
  const tuck = Math.max(0, tilt - 0.6);
  drawHelmet(g, colors, { x: shoulder.x + 6 + lean * 3 + tuck * headR, y: shoulder.y - headR * 0.85 + tuck * headR * 0.4 }, headR);
}

function drawBike(g: Graphics, vehicle: Vehicle, s: DrawState): void {
  const cfg = { ...TUNING.BIKE, ...vehicle.handling };
  const style = STYLES[vehicle.style];
  const half = cfg.WHEELBASE / 2;
  const axleY = cfg.CHASSIS_HEIGHT / 2 + cfg.SUSPENSION_REST_LENGTH;
  const ctx: FrameCtx = {
    g,
    colors: vehicle.colors,
    half,
    radius: cfg.WHEEL_RADIUS,
    axleY,
    ry: axleY - s.rearCompress,
    fy: axleY - s.frontCompress,
    throttle: s.throttle,
    flicker: s.flicker,
  };

  // Drawn entirely in the frame's space. The axles are pinned rigidly, so the
  // wheel centres are exactly (±half, axleY) here — no need to read them back
  // from the wheel bodies.
  g.save();
  g.translateCanvas(s.x, s.y);
  g.rotateCanvas(s.angle);
  drawWheel(g, style, -half, ctx.ry, cfg.WHEEL_RADIUS, s.rearSpin, vehicle.colors.wheelRim);
  drawWheel(g, style, half, ctx.fy, cfg.WHEEL_RADIUS, s.frontSpin, vehicle.colors.wheelRim);
  const pose = style.body(ctx);
  drawRider(g, vehicle.colors, pose, s.lean);
  style.front?.(ctx);
  g.restore();
}

/**
 * Draws the bike from the physics bodies each frame. Each vehicle's `style`
 * picks its own silhouette, wheels and rider pose; the rider is drawn, not
 * simulated (see Bike), so the pose is free.
 */
export class BikeRenderer {
  private readonly graphics: Graphics;
  /** Smoothed lean, so the rider shifts weight rather than snapping about. */
  private lean = 0;

  private readonly rearSpring: Spring = { compression: 0, velocity: 0 };
  private readonly frontSpring: Spring = { compression: 0, velocity: 0 };
  private lastRearY = 0;
  private lastFrontY = 0;
  private smoothedRearDelta = 0;
  private smoothedFrontDelta = 0;
  private primed = false;

  constructor(scene: Phaser.Scene) {
    this.graphics = scene.add.graphics();
    this.graphics.setDepth(10);
  }

  /**
   * Renders a vehicle at rest onto a plain canvas, for the garage cards. Every
   * vehicle is drawn at the same scale, so a Hauler reads as bigger than a
   * Trials bike.
   */
  static renderPreview(scene: Phaser.Scene, vehicle: Vehicle, canvas: HTMLCanvasElement): void {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    const view = PREVIEW_VIEW;
    const scale = Math.min(canvas.width / (view.maxX - view.minX), canvas.height / (view.maxY - view.minY));
    g.translateCanvas(canvas.width / 2 - ((view.minX + view.maxX) / 2) * scale, canvas.height / 2 - ((view.minY + view.maxY) / 2) * scale);
    g.scaleCanvas(scale, scale);
    drawBike(g, vehicle, {
      x: 0,
      y: 0,
      angle: 0,
      rearSpin: 0,
      frontSpin: 0.4,
      rearCompress: 0,
      frontCompress: 0,
      lean: 0,
      throttle: 0.7,
      flicker: 0.5,
    });
    g.generateTexture(canvas, canvas.width, canvas.height);
    g.destroy();
  }

  draw(bike: Bike, deltaMs = 16.67): void {
    const g = this.graphics;
    g.clear();

    const target = Phaser.Math.Clamp(bike.chassis.angularVelocity * 6 + bike.chassis.velocity.x * 0.02, -1, 1);
    this.lean += (target - this.lean) * 0.12;

    const dt = Phaser.Math.Clamp(deltaMs / 16.67, 0.25, 3);
    const rearY = bike.wheelRear.position.y;
    const frontY = bike.wheelFront.position.y;

    let rearCompress = 0;
    let frontCompress = 0;
    if (!this.primed) {
      // First frame: no history to diff against, so skip straight to "settled".
      this.lastRearY = rearY;
      this.lastFrontY = frontY;
      this.primed = true;
    } else {
      const rearDelta = rearY - this.lastRearY;
      const frontDelta = frontY - this.lastFrontY;
      const rearJolt = Math.max(0, rearDelta - this.smoothedRearDelta);
      const frontJolt = Math.max(0, frontDelta - this.smoothedFrontDelta);
      this.smoothedRearDelta += (rearDelta - this.smoothedRearDelta) * SUSPENSION.SMOOTHING;
      this.smoothedFrontDelta += (frontDelta - this.smoothedFrontDelta) * SUSPENSION.SMOOTHING;
      this.lastRearY = rearY;
      this.lastFrontY = frontY;
      rearCompress = stepSpring(this.rearSpring, rearJolt, dt);
      frontCompress = stepSpring(this.frontSpring, frontJolt, dt);
    }

    const angle = bike.chassis.angle;
    drawBike(g, bike.vehicle, {
      x: bike.chassis.position.x,
      y: bike.chassis.position.y,
      angle,
      rearSpin: bike.wheelRear.angle - angle,
      frontSpin: bike.wheelFront.angle - angle,
      rearCompress,
      frontCompress,
      lean: this.lean,
      throttle: Phaser.Math.Clamp(Math.abs(bike.chassis.velocity.x) / FULL_THROTTLE_SPEED, 0, 1),
      flicker: Math.random(),
    });
  }

  destroy(): void {
    this.graphics.destroy();
  }
}
