export const TUNING = {
  BIKE: {
    WHEEL_RADIUS: 34,
    // A real bike's mass is engine and rider, not wheels. These used to be the
    // other way up (wheels 4, chassis 1.2), which made the bike a dumbbell with
    // a feather for a body: drive torque threw the chassis about instead of
    // driving the wheel, and it could not hold a climb steeper than ~12°.
    WHEEL_MASS: 1.2,
    CHASSIS_MASS: 7,
    // Arcade grip. Climbing is traction-limited. NOTE: Matter uses the LOWER
    // friction of the two surfaces, so GROUND_FRICTION below has to rise with
    // this or the tyre value does nothing at all.
    WHEEL_FRICTION: 1.6,
    WHEEL_FRICTION_STATIC: 2,
    CHASSIS_WIDTH: 130,
    CHASSIS_HEIGHT: 26,
    TORSO_WIDTH: 34,
    TORSO_HEIGHT: 70,
    HEAD_RADIUS: 22,
    WHEELBASE: 150,
    /** Axle height below the frame. There is no suspension travel — see Bike.ts. */
    SUSPENSION_REST_LENGTH: 46,
    // Arcade, not simulation — tuned toward Hill Climb Racing: punchy off the
    // line, with enough air authority that a full flip is something you choose
    // in about a second of hang time rather than something you fight.
    //
    // These are the DEFAULTS. Each vehicle in src/data/vehicles.ts overrides the
    // handling values, so changing them here shifts the baseline rather than the
    // whole garage.
    //
    // Torque is far lower than it used to be because the wheels are far lighter:
    // what matters is that the tyre keeps grip, and spin beyond the ground speed
    // is wasted (see MAX_ANGULAR_VELOCITY).
    // Torque sets CLIMBING (measured: 0.34 holds 38 degrees, 0.15 stalls at 30)
    // and the spin cap sets TOP SPEED — independent knobs.
    MOTOR_TORQUE: 0.34,
    /** Backward drive once the bike has stopped. Vehicles override it. */
    REVERSE_TORQUE: 0.3,
    /**
     * Hill Climb Racing's brake pedal, on the ground: while the bike is still
     * moving forward it BRAKES; only once it is slower than
     * BRAKE_TO_REVERSE_SPEED does the same pedal reverse. Each step the brake
     * takes BRAKE_DECEL + BRAKE_DRAG x speed (px/step) off the forward speed
     * (see Bike.brake for why it's applied to the whole bike, not the tyres).
     * BRAKE_DECEL has to beat gravity's pull down a slope (~0.19 at 42deg, the
     * steepest descent the terrain allows) or a bike can't stop going downhill.
     */
    BRAKE_DECEL: 0.22,
    BRAKE_DRAG: 0.03,
    /** Forward speed (px/step, along the frame) below which the brake pedal reverses instead — 1 is ~60px/s, effectively stopped. */
    BRAKE_TO_REVERSE_SPEED: 1,
    /** Reverse top speed as a fraction of forward top speed — a slow creep, as in the game. */
    REVERSE_SPEED_FACTOR: 0.35,
    /**
     * Radians per step, and in practice the top-speed limit: the contact point
     * moves at most WHEEL_RADIUS x this per step (0.21 x 34 x 60 ~ 430px/s).
     * Vehicles override it — see src/data/vehicles.ts.
     */
    MAX_ANGULAR_VELOCITY: 0.21,
    /**
     * Slip allowed over the speed the bike is doing — see clampWheelSpeed.
     * Raised from 0.6 in the second arcade pass (see CLAUDE.md): the governor
     * was tying wheel spin so tightly to current ground speed that throttle
     * response read as gradual, physics-accurate acceleration rather than an
     * arcade punch. More slip margin means the wheel can visibly spin ahead of
     * the bike's actual speed under hard throttle.
     */
    TRACTION_SLIP: 1.1,
    /**
     * Spin floor (rad/step) so the bike can pull away from a standstill.
     * Raised from 0.1: at the old floor, gunning it from a near-stop (e.g.
     * stalled on a climb) produced almost no wheelspin and so almost no
     * forward force — it read as the bike being physically stuck rather than
     * an arcade vehicle that always has *something* to give when you floor it.
     */
    TRACTION_MIN_SPIN: 0.32,
    AIR_ROTATION_TORQUE: 0.85,
    /**
     * Upward kick when jumping, in px per step: ~1.8s of hang time, room for a
     * double flip. This and the flip rate are what make the game feel loose —
     * NOT gravity (see GRAVITY_Y — lowering it was tried and measured to wreck
     * climbing: 3300px climbed on a 30deg ramp at gravity 1.0, 520px at 0.85,
     * 230px at 0.68. It's a steep, non-linear cliff, not a free knob).
     *
     * Raised from 15 to 19 for more airtime, then to 23 in a follow-up request
     * for even more: hang time scales with JUMP_SPEED / gravity, so this stays
     * the lever that buys more air without touching gravity's grip cost.
     */
    JUMP_SPEED: 23,
    /**
     * Pitch authority the pedals keep while grounded (gas lifts the nose,
     * brake dips it). Without any, a steep descent noses the bike over and the
     * player can do nothing about it — measured: every run on the COVID map
     * somersaulted at the same spot.
     *
     * Torque = this x CHASSIS_MASS x WHEELBASE/2 — i.e. proportional to the
     * gravity moment that holds the bike flat, so every vehicle has the same
     * safety margin against tipping over. It used to be a fraction of each
     * vehicle's AIR_ROTATION_TORQUE, which tied ground wheelies to air-flip
     * strength: the light, flippy bikes (Dirt Bike, Trials, Rocket Sled) went
     * straight over backward within a second of holding gas on FLAT ground
     * (measured on the brake rig), and an earlier round of that coupling was
     * the "rotates on the gas pedal, life gets over" bug. 4.3e-4 is the
     * Commuter's proven value (0.225 torque at mass 7, wheelbase 150).
     */
    GROUND_PITCH_AUTHORITY: 4.3e-4,
    /**
     * Radians: how far the pedals' ground torque may tilt the nose away from
     * the bike's line of travel before it switches off (Bike.groundPitch). The
     * bike can still go further on its own — a crest, a landing — but the
     * pedal can't drive a wheelie or stoppie over the top. ~20deg; the Dirt
     * Bike and Trials hold an 11-16deg wheelie under full gas, inside it.
     */
    GROUND_PITCH_MAX_ANGLE: 0.35,
    /** Minimum gap between jumps, so it can't be spammed into flight. */
    JUMP_COOLDOWN_MS: 500,
    /**
     * Radians per step. Caps how fast the bike can pitch, so held gas in the air
     * is a controlled flip rather than an accelerating blender — without this,
     * torque accumulated over a long airtime spun the bike 35 times in 25
     * seconds and it never landed cleanly again.
     *
     * Raised from 0.18 alongside the JUMP_SPEED bump, so the longer hang time
     * has proportionally more rotation room to spend on flips rather than just
     * floating longer at the same spin rate. Nudged again 0.22 -> 0.25 with the
     * second JUMP_SPEED bump for the same reason.
     *
     * This cap is shared with the GROUND-pitch case (clampChassisSpin runs
     * regardless of airborne state), so raising it also raises the ceiling an
     * accidental grounded wheelie could reach. The ground-pitch torque itself is
     * GROUND_PITCH_AUTHORITY's job, sized so it can't start one on flat ground.
     */
    MAX_CHASSIS_ANGULAR_VELOCITY: 0.25,
    /**
     * How long both wheels must be off the ground before the pedals switch to
     * air-rotation. Bouncing over rough terrain drops contact for a frame or two
     * constantly; without this grace period the controls flip-flop mid-bump and
     * gas starts spinning the bike while it's effectively still driving.
     */
    AIRBORNE_GRACE_MS: 120,
    // NOTE: this is Matter's frictionAir, so it damps linear motion too. Keep it
    // low or it reads as the bike dragging an anchor.
    CHASSIS_ANGULAR_DAMPING: 0.004,
    /** Landings bounce a little instead of sticking. Arcade, not simulation. */
    WHEEL_RESTITUTION: 0.25,
  },
  WORLD: {
    /**
     * Leave this at 1. Lowering it to float the jumps looks like the obvious
     * "loosen it up" knob and is a trap: Matter's grip is the friction
     * coefficient times the NORMAL force, so lighter gravity means a lighter
     * tyre, and the unchanged drive torque just spins it. Measured on a 30°
     * ramp: gravity 1.0 climbs 3300px, 0.85 climbs 520px, 0.68 barely 230px.
     * Air time comes from JUMP_SPEED and flip rate instead, which cost nothing.
     */
    GRAVITY_Y: 1,
    /** Friction of the ground itself. Pairs with WHEEL_FRICTION — Matter takes the lower of the two. */
    GROUND_FRICTION: 1.6,
    /**
     * The ride-length knob. A year (or era) of closes is stretched over this
     * many pixels. The loosened bike cruises at 250-400px/s, so this is roughly
     * a 2-3 minute run (the hardest maps longer). Long on purpose — the user
     * wants long rides. Slopes are scale-invariant (the fitted height scales
     * with the width), so changing this lengthens the ride without flattening
     * the chart. Height is NOT set here: it is fitted per chart (see TERRAIN).
     */
    MAP_WIDTH: 44000,
    /** Landscape: the bike sits about a third of the way in, with the track ahead in view. */
    CAMERA_LOOKAHEAD: 380,
    RESPAWN_DELAY_MS: 1000,
    DEATH_Y: 1200,
  },
  /**
   * One terrain recipe for every map — the chart supplies the character. See
   * TerrainParams in src/systems/TerrainGenerator.ts for what each value means.
   * Maps can still override individual fields in src/data/presets.ts.
   */
  TERRAIN: {
    SMOOTH_PX: 100,
    TREND_PX: 600,
    CHOP_GAIN: 0.5,
    TARGET_MEDIAN_SLOPE_DEG: 9,
    // Heights scale with MAP_WIDTH (slopes are scale-invariant), so these move
    // with it — otherwise long maps clamp at the ceiling and flatten out.
    MIN_HEIGHT: 1400,
    MAX_HEIGHT: 3600,
    MAX_SLOPE_DEG: 42,
    /**
     * Set by the bike, not the charts. The bike can just about hold 34°, but
     * "just about" means crawling: GameStop's squeeze at the cap took six
     * minutes on its own. 30° is comfortably inside what it holds, and rallies
     * still rise at close to their real shape.
     */
    MAX_CLIMB_DEG: 30,
    CORNER_EASE_PX: 32,
  },
  /**
   * Difficulty is read off the generated terrain, never chosen — see
   * rateTerrain in src/systems/TerrainQuery.ts. Score = % of the ground that is
   * a climb at the cap + DROP_WEIGHT x % that is a steep drop. EASY/MEDIUM/HARD
   * are upper bounds on that score; above HARD is INSANE.
   */
  DIFFICULTY: {
    /** A climb within this many degrees of MAX_CLIMB_DEG counts as "at the cap". */
    CAP_TOLERANCE_DEG: 0.5,
    STEEP_DROP_DEG: 25,
    DROP_WEIGHT: 2,
    EASY: 12.4,
    MEDIUM: 22,
    HARD: 31,
  },
  TRICKS: {
    /**
     * A flip counts once the bike has turned this far short of a full rotation
     * — terrain slope means a clean landing rarely sits at exactly 360°.
     */
    FLIP_SLACK_TURNS: 0.2,
    BACKFLIP_POINTS: 300,
    FRONTFLIP_POINTS: 400,
    /** Airtime (ms) for "Big Air", and for the bigger "To The Moon". */
    BIG_AIR_MS: 1500,
    BIG_AIR_POINTS: 150,
    MOON_AIR_MS: 3000,
    MOON_POINTS: 450,
    /** Both wheels down within this window after a real jump = "Soft Landing". */
    SOFT_LANDING_WINDOW_MS: 90,
    SOFT_LANDING_MIN_AIR_MS: 700,
    SOFT_LANDING_POINTS: 100,
    /** Flip + soft landing in the same jump. */
    DIAMOND_HANDS_POINTS: 300,
    WHEELIE_MIN_MS: 1000,
    WHEELIE_POINTS_PER_SEC: 90,
    STOPPIE_MIN_MS: 500,
    STOPPIE_POINTS_PER_SEC: 160,
    /** Ground tricks only count while actually moving (px per physics step). */
    GROUND_TRICK_MIN_SPEED: 1.5,
    /** Sustained speed (px per physics step) for "Bull Run". */
    BULL_RUN_SPEED: 7,
    BULL_RUN_MS: 3000,
    BULL_RUN_POINTS: 200,
    /**
     * A trick is only banked once the landing has been survived this long, so a
     * flip that ends in a head-plant pays nothing.
     */
    CONFIRM_MS: 350,
    /** Tricks per multiplier step: x1, x1, x2, x2 ... up to MAX_MULTIPLIER. */
    STREAK_PER_LEVEL: 2,
    MAX_MULTIPLIER: 5,
  },
  COINS: {
    /** Ground coins: one every SPACING px, riding HEIGHT px above the line. */
    SPACING_PX: 320,
    HEIGHT_PX: 75,
    /** Crests followed by at least this much drop get an arc of air coins over the gap. */
    AIR_ARC_MIN_DROP_PX: 90,
    AIR_ARC_LOOKAHEAD_PX: 420,
    PICKUP_RADIUS_PX: 70,
  },
  SCORING: {
    /** Points for riding the whole map; partial distance pays pro rata. */
    DISTANCE_POINTS: 2000,
    COIN_POINTS: 25,
    /** Score multiplier on the map featured this week. */
    FEATURED_MULTIPLIER: 1.5,
    CRASH_PENALTY: 250,
    CRASHES_BEFORE_WIPEOUT: 3,
  },
  HUD: {
    FINISH_LINE_MARGIN: 80,
    /** Trick popups stay up this long. */
    TRICK_POPUP_MS: 1600,
  },
  UI: {
    TRANSITION_MS: 300,
    BIG_LANDING_VELOCITY: 14,
  },
} as const;
