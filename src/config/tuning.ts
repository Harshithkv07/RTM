export const TUNING = {
  BIKE: {
    WHEEL_RADIUS: 34,
    WHEEL_MASS: 4,
    WHEEL_FRICTION: 1.1,
    WHEEL_FRICTION_STATIC: 1.3,
    CHASSIS_MASS: 1.2,
    CHASSIS_WIDTH: 130,
    CHASSIS_HEIGHT: 26,
    TORSO_WIDTH: 34,
    TORSO_HEIGHT: 70,
    HEAD_RADIUS: 22,
    WHEELBASE: 150,
    SUSPENSION_REST_LENGTH: 46,
    SUSPENSION_STIFFNESS: 0.35,
    SUSPENSION_DAMPING: 0.15,
    // MOTOR_TORQUE/BRAKE_TORQUE/AIR_ROTATION_TORQUE were originally 1.4/1/1.8 and
    // CHASSIS_ANGULAR_DAMPING didn't exist. Riding the bike (holding gas, nothing
    // else) on flat ground with those values produced a runaway backward wheelie
    // that flipped past 90 degrees within ~1.5s, every time — not a feel issue,
    // an unplayable one ("the bike gets trapped always"). A light rear-wheel-drive
    // torque this strong relative to a light, tall-CoM chassis has no natural
    // equilibrium; real motorcycles rely on rider weight-shift and mechanical/tire
    // damping we don't model. These lower values plus CHASSIS_ANGULAR_DAMPING
    // (Matter's frictionAir on the chassis only, not the wheels) let it wheelie
    // and oscillate under sustained gas without looping — verified riding through
    // the phase-2 test track's rolling hills with zero crashes over an 8+ second
    // hold, versus crashing almost immediately before.
    // Arcade, not simulation — tuned toward Hill Climb Racing: punchy off the
    // line, and enough air authority that a full flip is a thing you choose to
    // do in about a second of hang time rather than something you fight.
    // MOTOR_TORQUE sat at 0.5 while a spawn bug was making the bike look
    // unstable; with that fixed there's headroom for a real engine again.
    // 2.4 came out of sweeping torque against a long map: 1.2 cruised at ~110px/s
    // (a five-minute crawl over 30000px), 2.4 reaches ~320px/s for a ~95 second
    // run with plenty of air and no loss of control. Speed is traction-limited,
    // not capped — MAX_ANGULAR_VELOCITY never binds at these values.
    MOTOR_TORQUE: 2.4,
    BRAKE_TORQUE: 1.5,
    MAX_ANGULAR_VELOCITY: 9,
    AIR_ROTATION_TORQUE: 3,
    /**
     * Radians per step. Caps how fast the bike can pitch, so held gas in the air
     * is a controlled flip (~1.2 rotations/sec) rather than an accelerating
     * blender — without this, torque accumulated over a long airtime spun the
     * bike 35 times in 25 seconds and it never landed cleanly again.
     */
    MAX_CHASSIS_ANGULAR_VELOCITY: 0.13,
    /**
     * How long both wheels must be off the ground before the pedals switch to
     * air-rotation. Bouncing over rough terrain drops contact for a frame or two
     * constantly; without this grace period the controls flip-flop mid-bump and
     * gas starts spinning the bike while it's effectively still driving.
     */
    AIRBORNE_GRACE_MS: 120,
    // Light touch: enough to stop ground wheelies snowballing, low enough that
    // deliberate flips still spin freely.
    CHASSIS_ANGULAR_DAMPING: 0.02,
  },
  WORLD: {
    GRAVITY_Y: 1,
    CAMERA_LOOKAHEAD: 200,
    RESPAWN_DELAY_MS: 1000,
    DEATH_Y: 1200,
  },
  TERRAIN: {
    // Texture is in WORLD PIXELS (wavelength + height), so these mean the same
    // thing no matter how long the map or how many closes the dataset has.
    // Wavelengths are long on purpose: these are rolling undulations, not chatter.
    // Short, tall bumps (300px/30px was tried) turn the ride into a pinball —
    // the bike launches off every crest and forward progress collapses.
    CHILL: {
      SMOOTH_WINDOW: 9,
      VOLATILITY_FACTOR: 1,
      MAX_SLOPE_DEG: 28,
      TEXTURE_WAVELENGTH_PX: 1500,
      TEXTURE_AMP_PX: 14,
    },
    STANDARD: {
      SMOOTH_WINDOW: 5,
      VOLATILITY_FACTOR: 1.8,
      MAX_SLOPE_DEG: 38,
      TEXTURE_WAVELENGTH_PX: 840,
      TEXTURE_AMP_PX: 18,
    },
    VOLATILE: {
      SMOOTH_WINDOW: 3,
      VOLATILITY_FACTOR: 3,
      MAX_SLOPE_DEG: 50,
      TEXTURE_WAVELENGTH_PX: 540,
      TEXTURE_AMP_PX: 27,
    },
  },
  SCORING: {
    AIR_TIME_BONUS_PER_SECOND: 15,
    CRASH_PENALTY: 60,
    CRASHES_BEFORE_WIPEOUT: 3,
  },
  HUD: {
    SPEED_DISPLAY_SCALE: 3.6,
    FINISH_LINE_MARGIN: 80,
  },
  UI: {
    TRANSITION_MS: 300,
    BIG_LANDING_VELOCITY: 14,
  },
} as const;
