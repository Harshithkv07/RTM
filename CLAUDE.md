# Ride the Markets — Project Context

## What this is
A 2D bike-riding game where terrain is generated from stock market data.
Players ride historical crashes, live daily charts, or upload their own graphs.

## Tech stack
- Phaser 3.80+ with Matter.js physics
- TypeScript strict mode
- Vite for dev/build
- No global state libraries — Phaser scenes hold state
- Assets in `/public/assets`
- Game code in `/src`

## Structure
- `/src/scenes` — Phaser scenes (Boot, Menu, Play, Results)
- `/src/systems` — Terrain gen, physics, camera, input
- `/src/data` — Preset stock data (JSON)
- `/src/ui` — HUD, menus (DOM overlays over canvas)
- `/src/lib` — Utilities, math, curve fitting

## Coding rules
- Types over `any` — always
- Every system exports a single class with clear inputs/outputs
- No magic numbers — tunable values live in `/src/config/tuning.ts`
- Physics tuning values are sacred — never change without asking the user
- Prefer composition over inheritance
- Tests only for pure functions (terrain gen, curve fitting)

## Current phase
[Update this each phase — Claude Code checks it]
Phase: 3 — Terrain interpretation engine

## Phase 3 notes
- `amplifyVolatility` in `TerrainGenerator.ts` uses exponent `factor` on the
  signed delta, not `1/factor` as the build plan's prompt 3A literally states.
  A unit test proved the literal `1/factor` formula does the opposite of its
  stated goal (it amplifies small noise more than big moves, since exponents
  below 1 pull small values toward 1 faster than large ones). `factor` alone
  correctly suppresses small deltas relative to big ones as it grows.
- Test data files in `public/data/*.json` are wrapped objects
  (`{ ticker, period, synthetic, note, data: [{t, price}] }`), not the bare
  `[{t, price}, ...]` array prompt 3C describes — matches the `synthetic: true`
  marker requirement from prompt 4A and lets the debug scene label the graph.
  Only the anchor points documented in each file's `note` (S&P Oct'07 high /
  Mar'09 low, BTC Apr/Jul/Nov '21 levels) are real; daily values between them
  are synthetic interpolation with noise, not actual closes.
- `TerrainDebugScene` (`?debug=terrain` query param) currently only loads
  `test-sp500-2008.json` per prompt 3B; the BTC and flat-month files exist as
  fixtures for later use but aren't wired into the debug view yet.

## Phase 2 notes
- Rider (torso + head) is fused into one compound Matter body with the chassis
  (`Bodies.setParts`), not a separately constrained body as the build plan's
  prompt 2A implies. This guarantees zero wobble between rider and chassis and
  makes head-plant collision detection reliable (Matter reports the specific
  compound sub-part, labeled "head", in collision pairs). Flagging this as a
  deliberate deviation from the literal prompt.
- Terrain is NOT a literal hand-typed point array. `src/config/testTrack.ts`
  generates the 8 described track features (flat/hills/ramp/gap/slopes/pit)
  from a small set of per-segment parameters (length, angle, amplitude) —
  tweak those instead of individual coordinates.
- `Phaser.Physics.Matter.Matter` (the raw Matter.js re-export) has no type
  declarations in Phaser's bundled .d.ts. `src/systems/Bike.ts` casts through
  `any` once at the top of the file to get typed `Body`/`Bodies`/`Constraint`
  statics — this is the only `any` in the codebase and is intentional.
- Starting tuning values for MOTOR_TORQUE/BRAKE_TORQUE/AIR_ROTATION_TORQUE/
  MAX_ANGULAR_VELOCITY were empirically sanity-checked (not felt/tuned) to
  produce visible, controllable motion given our bodies' explicit masses —
  they are a starting point for iteration, not tuned for feel.
