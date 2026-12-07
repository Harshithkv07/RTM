import { TUNING } from "../config/tuning";

/** One physics frame's worth of what the trick system needs to know. */
export interface TrickFrame {
  dtMs: number;
  rearGrounded: boolean;
  frontGrounded: boolean;
  /** Chassis angle in radians (Matter's: positive is clockwise on screen). */
  angle: number;
  /** Forward speed in px per physics step. */
  speed: number;
}

export interface TrickAward {
  name: string;
  base: number;
  multiplier: number;
  points: number;
}

interface PendingTrick {
  name: string;
  base: number;
}

interface PendingGroup {
  tricks: PendingTrick[];
  confirmAt: number;
}

interface Landing {
  at: number;
  airMs: number;
  rotation: number;
  secondWheelAt: number | null;
}

export interface TrickConfig {
  airborneGraceMs: number;
  flipSlackTurns: number;
  backflipPoints: number;
  frontflipPoints: number;
  bigAirMs: number;
  bigAirPoints: number;
  moonAirMs: number;
  moonPoints: number;
  softLandingWindowMs: number;
  softLandingMinAirMs: number;
  softLandingPoints: number;
  diamondHandsPoints: number;
  wheelieMinMs: number;
  wheeliePointsPerSec: number;
  stoppieMinMs: number;
  stoppiePointsPerSec: number;
  groundTrickMinSpeed: number;
  bullRunSpeed: number;
  bullRunMs: number;
  bullRunPoints: number;
  confirmMs: number;
  streakPerLevel: number;
  maxMultiplier: number;
}

const T = TUNING.TRICKS;
export const DEFAULT_TRICK_CONFIG: TrickConfig = {
  airborneGraceMs: TUNING.BIKE.AIRBORNE_GRACE_MS,
  flipSlackTurns: T.FLIP_SLACK_TURNS,
  backflipPoints: T.BACKFLIP_POINTS,
  frontflipPoints: T.FRONTFLIP_POINTS,
  bigAirMs: T.BIG_AIR_MS,
  bigAirPoints: T.BIG_AIR_POINTS,
  moonAirMs: T.MOON_AIR_MS,
  moonPoints: T.MOON_POINTS,
  softLandingWindowMs: T.SOFT_LANDING_WINDOW_MS,
  softLandingMinAirMs: T.SOFT_LANDING_MIN_AIR_MS,
  softLandingPoints: T.SOFT_LANDING_POINTS,
  diamondHandsPoints: T.DIAMOND_HANDS_POINTS,
  wheelieMinMs: T.WHEELIE_MIN_MS,
  wheeliePointsPerSec: T.WHEELIE_POINTS_PER_SEC,
  stoppieMinMs: T.STOPPIE_MIN_MS,
  stoppiePointsPerSec: T.STOPPIE_POINTS_PER_SEC,
  groundTrickMinSpeed: T.GROUND_TRICK_MIN_SPEED,
  bullRunSpeed: T.BULL_RUN_SPEED,
  bullRunMs: T.BULL_RUN_MS,
  bullRunPoints: T.BULL_RUN_POINTS,
  confirmMs: T.CONFIRM_MS,
  streakPerLevel: T.STREAK_PER_LEVEL,
  maxMultiplier: T.MAX_MULTIPLIER,
};

const TURN = Math.PI * 2;
const FLIP_PREFIX = ["", "", "Double ", "Triple ", "Quad "];

function wrapAngle(a: number): number {
  let out = a;
  while (out > Math.PI) out -= TURN;
  while (out < -Math.PI) out += TURN;
  return out;
}

function flipName(count: number, back: boolean): string {
  const prefix = FLIP_PREFIX[count] ?? `${count}x `;
  return `${prefix}${back ? "Backflip" : "Frontflip"}`;
}

/**
 * Watches the bike frame by frame and turns what it does into named tricks.
 *
 * Air tricks (flips, big air, soft landings) are measured over one jump and
 * resolved at the landing; ground tricks (wheelie, stoppie, bull run) when they
 * end. Nothing is banked until it has been survived for `confirmMs` — a flip
 * that ends in a head-plant pays nothing, and a crash also resets the streak.
 *
 * Every banked trick event (one jump, one wheelie) grows the streak by one, and
 * the streak sets the multiplier. The tricks inside one jump share a multiplier
 * rather than pumping it, so a single big jump can't max the streak by itself.
 */
export class TrickTracker {
  private readonly cfg: TrickConfig;
  private now = 0;
  private lastAngle: number | null = null;
  private offGroundMs = 0;
  private rotationSinceGround = 0;
  private airborne = false;
  private landing: Landing | null = null;
  private wheelieMs = 0;
  private stoppieMs = 0;
  private bullRunMs = 0;
  private pending: PendingGroup[] = [];

  streak = 0;
  totalPoints = 0;
  count = 0;
  best: TrickAward | null = null;

  constructor(config: TrickConfig = DEFAULT_TRICK_CONFIG) {
    this.cfg = config;
  }

  /** Multiplier the next banked trick will earn. */
  get multiplier(): number {
    return Math.min(this.cfg.maxMultiplier, 1 + Math.floor(this.streak / this.cfg.streakPerLevel));
  }

  update(frame: TrickFrame): TrickAward[] {
    const cfg = this.cfg;
    this.now += frame.dtMs;

    const turned = this.lastAngle === null ? 0 : wrapAngle(frame.angle - this.lastAngle);
    this.lastAngle = frame.angle;

    const anyGround = frame.rearGrounded || frame.frontGrounded;

    if (!anyGround) {
      this.offGroundMs += frame.dtMs;
      this.rotationSinceGround += turned;
      if (!this.airborne && this.offGroundMs >= cfg.airborneGraceMs) {
        this.airborne = true;
        this.endWheelie();
        this.endStoppie();
      }
    } else {
      if (this.airborne) {
        this.airborne = false;
        this.landing = {
          at: this.now,
          airMs: this.offGroundMs,
          rotation: this.rotationSinceGround,
          secondWheelAt: frame.rearGrounded && frame.frontGrounded ? this.now : null,
        };
      }
      this.offGroundMs = 0;
      this.rotationSinceGround = 0;
    }

    this.trackLanding(frame);
    if (!this.airborne) this.trackGroundTricks(frame);
    this.trackBullRun(frame);

    return this.bankConfirmed();
  }

  /** A crash voids everything in flight and resets the streak. */
  crash(): void {
    this.pending = [];
    this.landing = null;
    this.streak = 0;
    this.airborne = false;
    this.offGroundMs = 0;
    this.rotationSinceGround = 0;
    this.wheelieMs = 0;
    this.stoppieMs = 0;
    this.bullRunMs = 0;
    // The respawn snaps the chassis upright; that snap must not count as rotation.
    this.lastAngle = null;
  }

  private trackLanding(frame: TrickFrame): void {
    const landing = this.landing;
    if (!landing) return;
    if (landing.secondWheelAt === null && frame.rearGrounded && frame.frontGrounded) {
      landing.secondWheelAt = this.now;
    }
    const windowClosed = this.now - landing.at >= this.cfg.softLandingWindowMs;
    if (landing.secondWheelAt === null && !windowClosed) return;

    this.resolveLanding(landing);
    this.landing = null;
  }

  private resolveLanding(landing: Landing): void {
    const cfg = this.cfg;
    const tricks: PendingTrick[] = [];

    const turns = Math.abs(landing.rotation) / TURN;
    const flips = Math.floor(turns + cfg.flipSlackTurns);
    // Negative rotation is counter-clockwise: nose up while riding right — a backflip.
    const back = landing.rotation < 0;
    if (flips >= 1) {
      const per = back ? cfg.backflipPoints : cfg.frontflipPoints;
      tricks.push({ name: flipName(flips, back), base: Math.round(per * flips * (flips > 1 ? 1.5 : 1)) });
    }

    if (landing.airMs >= cfg.moonAirMs) tricks.push({ name: "To The Moon", base: cfg.moonPoints });
    else if (landing.airMs >= cfg.bigAirMs) tricks.push({ name: "Big Air", base: cfg.bigAirPoints });

    const soft =
      landing.airMs >= cfg.softLandingMinAirMs &&
      landing.secondWheelAt !== null &&
      landing.secondWheelAt - landing.at <= cfg.softLandingWindowMs;
    if (soft) {
      tricks.push({ name: "Soft Landing", base: cfg.softLandingPoints });
      if (flips >= 1) tricks.push({ name: "Diamond Hands", base: cfg.diamondHandsPoints });
    }

    this.queue(tricks);
  }

  private trackGroundTricks(frame: TrickFrame): void {
    const moving = frame.speed >= this.cfg.groundTrickMinSpeed;

    if (frame.rearGrounded && !frame.frontGrounded && moving) this.wheelieMs += frame.dtMs;
    else this.endWheelie();

    if (frame.frontGrounded && !frame.rearGrounded && moving) this.stoppieMs += frame.dtMs;
    else this.endStoppie();
  }

  private trackBullRun(frame: TrickFrame): void {
    if (frame.speed < this.cfg.bullRunSpeed) {
      this.bullRunMs = 0;
      return;
    }
    this.bullRunMs += frame.dtMs;
    if (this.bullRunMs >= this.cfg.bullRunMs) {
      this.bullRunMs = 0;
      this.queue([{ name: "Bull Run", base: this.cfg.bullRunPoints }]);
    }
  }

  private endWheelie(): void {
    if (this.wheelieMs >= this.cfg.wheelieMinMs) {
      const seconds = this.wheelieMs / 1000;
      this.queue([
        { name: `Wheelie ${seconds.toFixed(1)}s`, base: Math.round(seconds * this.cfg.wheeliePointsPerSec) },
      ]);
    }
    this.wheelieMs = 0;
  }

  private endStoppie(): void {
    if (this.stoppieMs >= this.cfg.stoppieMinMs) {
      const seconds = this.stoppieMs / 1000;
      this.queue([
        { name: `Stoppie ${seconds.toFixed(1)}s`, base: Math.round(seconds * this.cfg.stoppiePointsPerSec) },
      ]);
    }
    this.stoppieMs = 0;
  }

  private queue(tricks: PendingTrick[]): void {
    if (tricks.length === 0) return;
    this.pending.push({ tricks, confirmAt: this.now + this.cfg.confirmMs });
  }

  private bankConfirmed(): TrickAward[] {
    const awards: TrickAward[] = [];
    while (this.pending.length > 0 && this.pending[0].confirmAt <= this.now) {
      const group = this.pending.shift()!;
      const multiplier = this.multiplier;
      for (const trick of group.tricks) {
        const award = { name: trick.name, base: trick.base, multiplier, points: trick.base * multiplier };
        this.totalPoints += award.points;
        this.count++;
        if (!this.best || award.points > this.best.points) this.best = award;
        awards.push(award);
      }
      this.streak++;
    }
    return awards;
  }
}
