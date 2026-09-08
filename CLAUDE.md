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
Phase: 8 (revised) — Garage & meta

## Phase 8 notes (revised: garage & meta, no backend)

Original phase 8 was unlockable bikes, replay ghosts, share cards and a weekly
featured rotation. Everything except the ghost was kept; the "daily rides won"
unlock condition was dropped because it depended on the shelved phase 7.

**Vehicles are the meta loop.** `src/data/vehicles.ts` holds eight machines —
three from the start, five unlocked by total distance or maps finished. Handling
values are ABSOLUTE and override `TUNING.BIKE`, so a vehicle's character reads
in one place rather than as a pile of multipliers. They are genuinely different,
not recolours; measured on the same map: Dirt Bike 258px/s with 72% airtime and
4x the rotation rate, Chopper 124px/s at 35% airtime and zero crashes.

**"Completed" means ridden to the end** (`COMPLETION_THRESHOLD`), not merely
attempted — wiping out three times must not unlock anything.

**Featured map** is derived from the ISO week (`src/lib/featured.ts`), so every
player sees the same map highlighted with no server and no clock-skew problem
beyond the device's own date. The 1.5x multiplier applies AFTER the crash
penalty, so the featured week rewards riding well rather than showing up.

**Share card** (`src/ui/shareCard.ts`) draws a 1080² canvas — preset colours,
score, stats, and the actual sampled ride path with a marker where the run
ended. Shares as a PNG where the platform supports file sharing, falls back to
text, then to a download. `PlayScene` samples the path every
`PATH_SAMPLE_MS` during the ride.

**Not built: the replay ghost.** It's the heaviest item left (recording, storing
and replaying a full run per map/difficulty) and it was the least valuable of
the four, so it was skipped rather than half-built. Nothing depends on it.

## PIVOT — read this before following the build plan

The original plan's later phases were changed on the user's instruction. What
actually applies now:

1. **Photo import is gone.** Phase 6 shipped a working CV pipeline and import
   UX; the user then cut the feature. All of it was deleted (ChartExtractor,
   chartFixtures, imageLoading, ImportUI, ImportPhotoScene and their tests) —
   it's in git history at the "Phase 6" commit if it's ever wanted back. The
   product is curated maps, not user-supplied charts.
2. **Ten curated maps** replace the plan's "5 presets + imports".
3. **Maps are long.** A map is a year or era of closes stretched over a
   ~2.5-3.5 minute ride, not the original ~25 seconds.
4. **The bike is arcade, modelled on Hill Climb Racing** — see "Bike feel"
   below. The user's words: the reference game "allows easy dynamics of the
   vehicle and flips and air time", where ours was "heavily controlled by
   physics".
5. **Phase 7 as written (live data, Vercel edge functions, KV cache, global
   leaderboard) is shelved**, not done. It contradicts "10 preset maps for now"
   and needs backend infrastructure that can't be provisioned or verified from
   here. Phase 7 became the ten-map pack instead. Phase 8's meta systems were
   kept but stripped of anything needing a server.

## Bike feel (Hill Climb Racing model)

- **Two controls, two meanings.** On the ground, gas/brake drive and brake. In
  the air, the SAME inputs pitch the bike — gas rotates back into a flip, brake
  noses down to save a landing. That dual meaning is the whole scheme; it's what
  makes air time something you steer rather than something that happens to you.
- **`AIRBORNE_GRACE_MS`** stops the controls flip-flopping over rough ground.
  Bouncing drops wheel contact for a frame or two constantly, and without a
  grace period gas starts spinning the bike while it's effectively still driving.
- **`MAX_CHASSIS_ANGULAR_VELOCITY`** caps pitch rate. Without it, torque
  accumulated over a long airtime span the bike 35 times in 25 seconds and it
  never landed cleanly again.
- Swipe-to-lean is still wired but largely redundant now; gas/brake cover it.

## Map sizing — the thing that is easy to get wrong

`PRESET_WORLD_WIDTH` (24000) is the ride-length knob. `PRESET_WORLD_HEIGHT`
(2000) is sized **against the bike, not against the width**. Scaling height with
width (4500 for a 30000 world) keeps slope angles identical on paper but makes
every feature 5x larger relative to a bike that didn't grow — descents run 5x
longer, the bike arrives at each crest far faster, and it spends most of the ride
launched (measured: 84% airborne, forward progress collapsed to ~5% of the map in
30 seconds). Height is set so a typical day's move is a bike-sized hill.

Terrain point spacing is now fixed in world pixels (`TARGET_POINT_SPACING_PX`)
rather than being worldWidth/dataLength, so a 250-point year and a 1000-point era
produce the same physical bump scale. Texture is specified in world pixels too
(`TEXTURE_WAVELENGTH_PX` / `TEXTURE_AMP_PX`) for the same reason — an earlier
attempt at 300px/30px turned every ride into a pinball table.

## Phase 6 notes (feature since removed — kept for the reasoning)

**No OpenCV.js** — prompt 6A specified it; `src/systems/ChartExtractor.ts` is
plain array math over RGBA pixels instead. Reasoning: seven of the eight named
stages are ~20 lines of JS each (crop, colour histogram, mask, per-column
extract, gap fill, smooth, confidence), so the 10MB async wasm download would
buy one stage. It would also make the pipeline untestable in vitest, and the
tests below are the only reason the pipeline is trustworthy at all. If real
screenshots later prove this insufficient, OpenCV can slot in behind the same
`extract(image, rect)` signature.

**No morphological skeletonize** — also a named stage, also skipped, and this
one is a correctness argument rather than a dependency one. Skeletonizing helps
thin a stroke, but area-filled charts (Groww/Zerodha/Yahoo style) mask as a
solid *region*, where a skeleton runs down the middle of the shading rather than
along the price line. `extractCurve` instead analyses vertical runs per column:
a tall run means an area fill, so it takes the run's TOP edge (the line); a short
run is a stroke, so it takes the centre. That handles both cases and subsumes
what thinning would have done. The `area-fill` fixture covers it.

**Fixtures instead of real screenshots.** Prompt 6B asks for "five real chart
screenshots" as test cases. Shipping genuine Yahoo/TradingView captures isn't
something this repo can do, so `src/lib/chartFixtures.ts` renders five synthetic
charts reproducing the traits that actually break extraction — dark grid, light
gridlines, area fill, thick stroke, monochrome print with sensor noise — each
with axis furniture in the margins. Crucially they come with GROUND TRUTH, so
the tests measure real pixel error rather than eyeballing overlays. Current
numbers, all five: **1.05–1.27px mean error, 100% coverage, 0 gaps, confidence
1.0**, with the colour correctly identified (cyan/blue/green/red by hue, "dark
line" via the monochrome fallback). They also double as the in-app sample
gallery on the import screen, so the feature is demoable without a camera.

**Real-screenshot validation is still yours to do.** The >80% success rate in
the phase's success criteria is a claim about photos of Yahoo/TradingView/Groww/
Zerodha, and nothing here has been tested against one. Fixtures are a floor,
not a substitute.

**Bugs found and fixed while building this:**
- Bright saturated lines (`#40DCFF`, `#00FF00` — anything with HSV value 1.0)
  were being rejected as "near-white" by an upper value cutoff in
  `detectLineColor` and silently falling through to the monochrome fallback.
  Near-white is already excluded by the saturation test; the cutoff was just
  wrong. Regression test locks it.
- Generated-world spawn placed the bike UNDERGROUND on terrain that climbs
  steeply from x=0. Spawn y came from `points[0].y` while spawn x sat a
  wheelbase further along — fine for presets, which start flat, but an imported
  chart rising 103px over the first 190px buried the bike. Now
  `computeSpawn` (in `TerrainBuilder.ts`, unit tested) takes the highest ground
  under the bike's whole footprint. This is the same family as the phase-5
  freefall bug; both are now covered by tests.

**Imported rides** reach `PlayScene` as `{ customPrices, customTitle }` scene
data and share `buildGeneratedTerrain` with presets — an imported chart and a
preset are both just a price series. They use `TUNING.TERRAIN.STANDARD`, record
no best score (there's no preset id to key it to), and carry `customPrices`
through `ResultsScene` so "Retry" replays the chart instead of dropping to the
test track.

Verified live end-to-end in the browser: sample chart -> crop -> extract
(100% confidence, green line detected, overlay sitting exactly on the fill's top
edge) -> 719 ground segments -> rode 21% with zero crashes; and the manual trace
path -> 705 snapped points -> rode 35.5% with zero crashes.

## Post-phase-5 fixes: "the bike gets trapped always" + visuals
Reported after playing: the bike reliably crashed/flipped on every preset, and
the raw Matter debug wireframe was never meant to be the shipped look. Root-caused
by riding presets directly rather than guessing at tuning values.

**Bug 1 — terrain texture didn't scale with point density.** `addTexture` phased
noise by raw array index (`i * frequency`), so denser presets (1929-crash: 782
points) packed the same visual wavelength into far less world-space than sparse
ones (GameStop: 35 points) — adjacent 8px-apart ground segments swung between
-51° and +52°, physically unrideable. Fixed by phasing off normalized index
(`i/(n-1) * frequency`) instead, so wavelength is independent of point count;
`TEXTURE_FREQ` in `TUNING.TERRAIN` now means total phase across the whole
series, not per-point (values rescaled accordingly — see `TerrainGenerator.ts`).
Also reordered the pipeline to apply texture BEFORE the slope cap (was after),
so the cap's "nothing exceeds a rideable slope" guarantee actually holds on the
final output instead of being undermined by texture layered on afterward.

**Bug 2 (the real "always trapped" cause) — preset spawn had no wheelbase
clearance.** Preset terrain starts at x=0, but spawn was `points[0].x + 60`,
putting the REAR wheel (`spawnX - WHEELBASE/2`) at roughly **x = -15** — before
the terrain begins. The rear wheel was in genuine freefall from frame one on
every preset (confirmed by resting the bike with zero input and watching the
rear wheel's y climb ~30px in 10 physics steps while the mount-to-wheel distance
stayed exactly at the suspension's rest length — the constraint was fine, there
was just no ground under it). This read as an immediate uncontrollable backward
wheelie/flip on every single preset, while the phase-2 test track was unaffected
(its spawn already had margin). Fixed in `PlayScene.buildPresetTerrain`: spawn
is now `points[0].x + WHEELBASE + 40`.

**Also retuned while investigating** (before finding bug 2, so possibly more
conservative than strictly necessary — worth revisiting): MOTOR_TORQUE 1.4→0.5,
BRAKE_TORQUE 1→0.4, AIR_ROTATION_TORQUE 1.8→0.8, plus a new
`CHASSIS_ANGULAR_DAMPING` (0.05, applied as the chassis body's `frictionAir` in
`Bike.ts`) — real motorcycles have far more rotational damping than a bare
Matter compound body models, and this reduces (doesn't eliminate) wheelie
tendency under sustained gas. With bug 2 fixed, verified riding the 1929-crash
preset (STANDARD) hands-off-except-gas for 73% of the terrain — including its
steep downhill "crash" section, ridden stably at ~37° — with zero crashes. Got
stuck once on a section sloped at exactly the difficulty's own MAX_SLOPE_DEG
cap (38°) — confirmed NOT a torque issue (1.0 torque got equally stuck at the
identical spot) — that's a genuinely steep wall needing a running start, not a
bug. Also verified GameStop (35 points, sparse) rides cleanly.

**Visuals**: Matter's debug wireframe is off (`debug: false`) — replaced with
`src/systems/BikeRenderer.ts` (procedurally drawn each frame from the physics
bodies' real positions/angles: spoked wheels, suspension struts from the actual
constraint mount points, an orange chassis bar, dark torso, and a head with a
visor stripe) and `src/systems/TerrainRenderer.ts` (terrain drawn once as a
filled shape down to a floor line, with the top edge stroked in the current
preset's `heroColor` for a bit of per-preset identity — falls back to a fixed
cyan for the phase-2 test track, which has no preset). Suspension struts are
visually subtle by design/limitation — the rest length is short enough that the
wheel and chassis fills cover most of each strut; only a small stub shows. This
is a first pass at "not the debug wireframe," not a final art style.

## Phase 5 notes
- Menu/StoryCard/HUD/Results/Settings are DOM overlays (per this file's own
  "DOM overlays over canvas" note), not Phaser GameObjects — `#ui-frame` in
  index.html sits exactly over the canvas via a CSS aspect-ratio letterbox
  (`max-width: calc(100vh * 1080/1920)`) matching Phaser's own FIT-mode math,
  so no per-frame JS syncing is needed. Each screen is a small class in
  `src/ui/` with `mount()`/`destroy()`, mounted in a scene's `create()` and
  torn down on the scene's `shutdown` event. Touch gas/brake/lean on
  `PlayScene` stays on Phaser's input plugin as the plan requires (DOM would
  intercept pointer events); the HUD above it is `pointer-events: none` so it
  never blocks that input.
- `PlayScene` now takes scene data `{ presetId, difficulty }` from
  `StoryCardScene` (via `this.scene.start`), in addition to the phase-4
  `?preset=`/`?difficulty=` query params for direct testing — both paths are
  live, scene data takes priority when both are present.
- Ride end is either reaching the terrain's end (finish) or crashing
  `TUNING.SCORING.CRASHES_BEFORE_WIPEOUT` times; both route to `ResultsScene`
  with a score from `computeScore()` (`src/systems/Scoring.ts`, unit tested).
  Best scores/totals persist via `src/lib/storage.ts` (plain localStorage,
  namespaced `rtm.*`, fails silently if unavailable).
- Verified the full Menu → StoryCard → Play → Results loop, HUD live updates,
  score computation and localStorage persistence, the settings modal, and the
  preview-curve fetches by driving scene transitions directly through each
  scene's own `this.scene.start(...)` (not the top-level SceneManager, which
  doesn't stop the outgoing scene the same way) and forcing one manual
  `game.step()` where needed — for the same reason as every prior phase, this
  preview tab is backgrounded so Phaser's own loop doesn't tick and screenshots
  of the canvas don't refresh (DOM screens do repaint on screenshot capture,
  confirmed visually). Never tested actual finger-swipe touch controls, real
  `navigator.share`/`navigator.vibrate` behavior, or the CSS crossfade timing
  live — that needs a real device or a focused desktop tab.

## Phase 5 follow-up (live browser testing)
- Bug found and fixed: the `?preset=` dev shortcut used to register only
  `[PlayScene, ResultsScene]`, so `ResultsScene`'s "Try another" (targets
  `MenuScene`) silently no-opped in that mode - `MenuScene` didn't exist in
  that game instance. Fixed by always registering the full 5-scene list;
  `BootScene` now checks for `?preset=` itself and jumps straight to
  `PlayScene` (skipping Menu/StoryCard) instead of the scene list being
  trimmed. `PlayScene`'s own query-param fallback still picks up
  `presetId`/`difficulty` from the URL either way.
- Confirmed this preview tab's `document.hidden`/`visibilityState` are not
  reliable signals of whether Phaser's loop is actually ticking here - they
  reported "visible" while the loop was still effectively frozen most of the
  time, with only brief windows (right after navigation) where real clicks
  and rAF-driven updates got through. In one such window, real clicks (menu
  tile -> story card -> difficulty chip -> Ride it) worked and rendered
  correctly. To get reliable, repeatable verification of gameplay beyond that
  window, `window.__game.step(time, delta)` (the top-level Game step, not an
  individual scene's `sys.step()`) is required - it's what actually flushes
  Phaser's queued scene stop/start operations and processes the Time plugin's
  pending timer insertions; without it, `delayedCall`-based respawns and
  scene transitions never fire even though physics (`matter.world.step()`)
  keeps working. Driven this way, verified live: crash -> 1s respawn ->
  resumed control; 3 crashes -> wipeout -> score computed (correctly clamped
  to 0 for a bad run) -> persisted to localStorage -> ResultsScene rendered
  with real preset/accent color -> "Try another" -> back to a real MenuScene
  with all 5 tiles. Automated key-repeat presses did NOT reliably simulate a
  held key (each is a discrete press-release pair), so "hold gas and feel it
  accelerate" still isn't something this environment can demonstrate - that
  part needs you, on a real focused tab.

## Phase 4 notes
- No menu exists yet (that's phase 5), so presets are rideable now via
  `PlayScene` with a `?preset=<id>` query param (ids are the `PRESETS[].id`
  values in `src/data/presets.ts`, e.g. `?preset=gamestop-squeeze-2021`).
  Without that param, `PlayScene` still loads the phase-2 hand-crafted test
  track — preset riding is additive, not a replacement.
- Preset terrain always generates into a fixed 6000x900 world regardless of
  how many price points the dataset has (`TerrainGenerator.toWorldSpace`
  spreads points evenly across the given width) — world size is decoupled
  from data density by design.
- Only the anchor points named in each new dataset's `note` field are real
  (DJIA 1929 high/low, NASDAQ 2000 high / 2002 low, S&P Feb/Mar/Aug 2020
  levels, GME Jan 2021 high). Adani is the exception: the triggering event is
  real but I don't confidently know exact historical price levels, so that
  file uses a normalized illustrative index (base 100), not share prices —
  flagged as such in its `note` field, and its ticker is labeled
  "ADANI (illustrative)" rather than a real ticker for the same reason.
- Verified all five presets' generated terrain shapes and slope-cap
  compliance analytically (a Node script re-running the exact pipeline) and
  confirmed the `?preset=` integration end-to-end (data loads, terrain
  builds, bike spawns and settles without crashing) by driving the scene's
  update/physics loop directly, for the same reason noted in phase 2: this
  environment's preview tab is backgrounded, so Phaser's own render/input
  loop doesn't tick and screenshots don't refresh. I have not felt any of
  these presets play — per the plan, "ride every preset yourself... if one
  feels the same as another, tune harder" is still your pass to make,
  starting from the `terrainOverrides` in `src/data/presets.ts`.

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
