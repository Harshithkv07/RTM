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
    MOTOR_TORQUE: 0.5,
    BRAKE_TORQUE: 0.4,
    MAX_ANGULAR_VELOCITY: 6,
    AIR_ROTATION_TORQUE: 0.8,
    CHASSIS_ANGULAR_DAMPING: 0.05,
  },
  WORLD: {
    GRAVITY_Y: 1,
    CAMERA_LOOKAHEAD: 200,
    RESPAWN_DELAY_MS: 1000,
    DEATH_Y: 1200,
  },
  TERRAIN: {
    // TEXTURE_FREQ is total phase (radians) across the whole series, not per-point -
    // see the comment on addTexture() in TerrainGenerator.ts. These values assume the
    // ~6000px world width PlayScene generates preset terrain into.
    CHILL: {
      SMOOTH_WINDOW: 9,
      VOLATILITY_FACTOR: 1,
      MAX_SLOPE_DEG: 28,
      TEXTURE_FREQ: 25,
      TEXTURE_AMP: 0.015,
    },
    STANDARD: {
      SMOOTH_WINDOW: 5,
      VOLATILITY_FACTOR: 1.8,
      MAX_SLOPE_DEG: 38,
      TEXTURE_FREQ: 45,
      TEXTURE_AMP: 0.02,
    },
    VOLATILE: {
      SMOOTH_WINDOW: 3,
      VOLATILITY_FACTOR: 3,
      MAX_SLOPE_DEG: 50,
      TEXTURE_FREQ: 70,
      TEXTURE_AMP: 0.03,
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
