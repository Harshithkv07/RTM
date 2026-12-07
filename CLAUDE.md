# Ride the Markets — Project Context

## What this is
A 2D bike-riding game where terrain is generated from stock market data.
Players ride ten curated moments in market history, built from REAL daily
closes. The reference product is StonkRider (stonkrider.com) — see "StonkRider
parity" below.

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
Phase: StonkRider parity (landscape, real data, chart terrain, tricks, price HUD)

## StonkRider parity — read this first

The user pointed at StonkRider as the product being remade and asked for all
of the recommended changes except one: **rides stay long** (the user explicitly
kept long maps — `MAP_WIDTH` is 32000, a 2-4 min run, against StonkRider's ~30 s).

**Landscape.** Game is 1920x1080; `#ui-frame` letterboxes to 16:9. Touch devices
held upright get a "rotate your phone" overlay (index.html, CSS only). UI type
scales off the short side (`html { font-size: clamp(9px, 2.1vmin, 17px) }`).

**Real data.** `scripts/fetch-market-data.mjs` pulls daily closes from Yahoo
Finance's chart API into `public/data/*.json` (`synthetic: false`, `source`,
`currency`). Run once, commit the output; the game never fetches market data at
runtime. Yahoo only has the Dow from 1992, so 1929 and 1987 use the S&P 500.
GME is scaled x4 to undo the 2022 split (so the famous $347 close reads $347);
TSLA is left split-adjusted. `presets.test.ts` checks every file is real,
time-ordered and a year or longer.

**Chart terrain (TerrainGenerator).** The old texture/volatility-amplification
pipeline is gone. Now: normalize → smooth over SMOOTH_PX of days → split into
TREND (moving average over TREND_PX) and CHOP (the daily wiggle), keep the trend
at full height and CHOP_GAIN of the chop → fit the world height so the median
day is TARGET_MEDIAN_SLOPE_DEG → resample → cap slopes → round corners. Height
is per chart now (`GeneratedTerrain.height`), not a constant.

Things measured the hard way, in the order they were found:
- **Ground rectangles hung centred on the line**, so the ridden surface was 30px
  above the drawn one and every convex corner had a notch. Chart terrain has a
  corner every trading day, so it bounced the bike constantly. Rectangles now
  hang below the line with their top face flush (`buildTerrainFromSegments`).
  Wheels now rest exactly one radius above the drawn line.
- **Raw daily chop is too rough for this bike.** At full size 1 day in 10 is a
  30°+ step. CHOP_GAIN 0.25 keeps the real day-to-day pattern at a rideable size.
- **The bike can only hold a ~12-14° sustained climb** (it hops and rolls back
  above that — see "Bike climbing" below). So climbs are capped at MAX_CLIMB_DEG
  12 while descents keep MAX_SLOPE_DEG 50.
- **Climbs are capped BACKWARD, descents forward** (`capGradient`). Capping a
  climb forward makes the ground lag the price; GameStop's squeeze never got
  near its peak before the price turned and the map lost its story. Backward
  capping starts the ramp earlier so the peak lands on its date at full height.
  Unit-tested ("keeps a short spike's peak...").
- The old build's 180-240 px/s "baseline" was on terrain that was partly FLAT
  (old GameStop was a plateau at the ceiling for its first 6000px) — it is not
  a fair benchmark for real charts.

Measured with the auto-levelling pilot on the final tuning: every map rides at
roughly 100-260 px/s, which is a 2-4 minute run over the 32000px maps (the
hardest, GameStop, longer). Only GameStop still costs the pilot lives; a human
with the jump and the pitch controls should do better.

**Difficulty comes from the chart.** No player-picked difficulty any more.
`rateTerrain` scores % of ground that is a climb at the cap + 2x % that is a
steep drop; thresholds in `TUNING.DIFFICULTY`. Each preset carries its label and
`presets.test.ts` regenerates every map and fails if a label drifts.

**Tricks & scoring.** `src/systems/Tricks.ts` (`TrickTracker`, pure, tested):
flips by accumulated airborne rotation (with FLIP_SLACK_TURNS), Big Air / To The
Moon by hang time, Soft Landing (both wheels inside a window), Diamond Hands
(flip + soft landing), Wheelie, Stoppie, Bull Run (sustained speed). Nothing
banks until the landing is survived CONFIRM_MS; a crash voids pending tricks and
resets the streak. Streak multiplier x1→x5, one step per STREAK_PER_LEVEL banked
events (tricks in one jump share a multiplier). Score = distance (2000 for a
full map) + trick points + coins x25 - crashes x250, featured x1.5.
Best scores moved to `rtm.bestScores.v2`, keyed per map.

**Coins** (`src/systems/Coins.ts`): a ground trail every SPACING_PX plus arcs
along the ballistic path off crests that drop away. Deterministic.

**HUD**: ticker/score/price-under-the-bike with % change/date/coins top-left,
clock + streak top-centre, minimap of the whole chart with a position dot
top-right, trick call-outs centre. Month ticks with the close are drawn along
the ground; parallax skyline behind.

**Checkpoints.** A crash respawns at the last point the bike was riding cleanly
(both wheels down, near level), not at the start of a 24,000px map.

**Map data cache bug (pre-existing, fixed).** PlayScene loaded every map under
the JSON key "presetData"; Phaser's loader skips keys already cached, so the
second map ridden in a session silently got the first map's data. Keys are now
per map.

## The bike (rebuilt — read before touching physics)

The user's verdict on the old bike was "this is not accurate to a proper bike
firstly and why isnt it moving forward at all", which turned out to be one
problem wearing two hats. It is now a heavy frame on two light wheels, each
PINNED with a zero-length axle, with the rider drawn rather than simulated.

What was wrong, in the order it was found (all measured on a purpose-built flat
and constant-slope rig, not eyeballed):

1. **The rider was part of the physics body.** Frame + torso + head were fused
   with `setParts`, and a compound body with wheels pinned below its centre of
   mass does not settle in Matter: parked on flat ground with no input it gained
   height every frame and floated. THIS was the root cause — the bike hopped
   along flat ground (93% airborne), spun its wheel, and stalled on ~12° climbs.
   The rider is drawn now, and a head-plant is a geometry check against the
   terrain (`Bike.headPosition`), not a collision.
2. **One soft constraint per wheel is a pendulum**: under drive the rear wheel
   swung forward around its mount and lifted off.
3. **Two constraints per wheel** (twin springs, and a rigid swingarm + shock)
   are over-constrained — they fight and pump energy in. Also rejected.
4. **Masses were inverted**: wheels 4 each against a 1.2 frame. Now 1.2 against 7.
5. **Ground friction capped tyre grip.** Matter uses the LOWER friction of the
   pair, and the ground was 1, so raising WHEEL_FRICTION did nothing until
   `WORLD.GROUND_FRICTION` rose with it.
6. **Steep DESCENTS need ground pitch authority.** With lean only available in
   the air, every run on the COVID map somersaulted at the same drop. The
   controls now keep `GROUND_PITCH_SCALE` of their authority while grounded, so
   holding gas lifts the nose over a drop. Crashes there went 3 -> 0.
7. **Chart terrain gives no air**, because chart crests are broad: at riding
   speed a bike only leaves the ground on a crest tighter than ~70px radius.
   Rather than bend the charts into ramps, there is now a JUMP (Space, or both
   thumbs on touch). Flips come from the jump, not from the terrain.
8. **Traction control is wrong here.** Clamping wheel spin to rolling speed
   kills the drive entirely: in Matter the tyre's SLIP is what generates forward
   force. The spin cap exists only to stop runaway spin (and, at the extreme,
   the bike pitching over its own front wheel).

Measured on the rig afterwards: rests perfectly still, 0-7% airborne on flat
ground, 0-290px/s in ~0.4s, and it holds a **38° climb** (the old one stalled at
12°). Torque sets climbing, the spin cap sets top speed — they are independent,
which is how the bike can climb like Hill Climb Racing and still take 2-3
minutes over a map.

## Making it feel loose (the arcade pass)

The rebuilt bike was solid but "followed the physics engine too promptly" — no
sense of speed, no hang time. What worked, and the one trap:

- **Do NOT lower gravity.** It looks like the obvious float knob and it quietly
  destroys climbing: Matter's grip is friction x NORMAL force, so a lighter bike
  has a lighter tyre while the drive torque is unchanged, and the wheel just
  spins. Measured on a 30° ramp — gravity 1.0: 3300px climbed; 0.85: 520px;
  0.68: 230px. Gravity stays at 1.
- **Air comes from JUMP_SPEED and the flip rate**, which cost nothing: 15 and
  MAX_CHASSIS_ANGULAR_VELOCITY 0.18 give ~1.6s of hang and a full rotation
  (holding gas) with room to spare.
- **Speed comes from the wheel-spin cap**, which is independent of torque
  (torque is climbing). 0.21 gives ~440px/s, up from ~290.
- **Slip has to scale with speed** (`clampWheelSpeed`). One flat spin ceiling
  high enough for the top speed made climbing a coin-flip — it passed a 36° ramp
  and stalled on a 34° one depending on the run-up. Allowing slip proportional
  to the speed the bike is actually doing, with a floor to pull away from a
  standstill, keeps both.
- Small stuff: wheel restitution 0.25 so landings bounce rather than stick, and
  less angular damping so the bike rotates freely.

Measured after: ~440px/s top speed, 0-200px/s in 0.5s, 1.6s jumps, and 5-37% of
a map spent airborne (it was 0-7%).

Knock-on changes once the bike got quick:
- `MAP_WIDTH` 32000 -> 44000, so a map is still a 1.8-2.7 minute ride rather
  than 1.5. MIN/MAX_HEIGHT moved with it (heights scale with width, and leaving
  the ceiling put would have clamped the tall maps flat).
- `MAX_CLIMB_DEG` 34 -> 30. The bike *can* hold 34° but only by crawling, and
  GameStop's squeeze at the cap took six minutes on its own.
- GameStop keeps a per-map override at 22° (the one map that is a vertical
  line); it now rides in 2.7 min instead of 6.4.
- `rateTerrain` takes the map's OWN climb cap. Rating a map with a gentler
  override against the shared cap counted none of its climbs and called the
  hardest map in the pack MEDIUM.

**Because the bike climbs now, the terrain no longer has to be flattened for
it**: `MAX_CLIMB_DEG` went 12 -> 34, `CHOP_GAIN` 0.25 -> 0.5 and
`TARGET_MEDIAN_SLOPE_DEG` 6 -> 9, so the maps are much closer to the real
charts than they were. If the bike is ever changed again, re-run the rig and
move these with it.

There is NO suspension travel in the physics (pinned axles); `BikeRenderer` is
free to fake it. The renderer draws a real motorcycle — frame, tank, seat,
engine, exhaust, forks, swingarm, spoked wheels with tread — and a rider whose
lean is smoothed from the frame's angular velocity and speed.

## Phase 8 notes (revised: garage & meta, no backend)

Original phase 8 was unlockable bikes, replay ghosts, share cards and a weekly
featured rotation. Everything except the ghost was kept; the "daily rides won"
unlock condition was dropped because it depended on the shelved phase 7.

**Vehicles.** `src/data/vehicles.ts` holds eight machines, ALL unlocked from
the start (the user asked for this; the `UnlockRule` machinery is kept and
tested on stand-ins, so re-locking a bike is a one-line data change). Each has
its own `style`, which picks a distinct silhouette, wheel look and rider pose in
`BikeRenderer` (street, motocross, chopper, scrambler, trials, faired sport,
cargo hauler, rocket sled) — they used to share one drawing in different
colours. The garage cards show `BikeRenderer.renderPreview` images, i.e. the
same drawing code as the ride. Handling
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

## Gas and brake (Hill Climb Racing pedals) — measured on `bike-rig.html`

`bike-rig.html` (dev server, `/bike-rig.html`; `?climb` for the uphill test)
steps Matter by hand, so it measures the real `Bike` without the game loop or
input — this preview can't send input to the canvas at all (verified: zero
pointer events reach it), so the rig is the only way to check physics here.
**Re-run it after any change to `TUNING.BIKE` or vehicle handling.** Last run:
every vehicle stops from top speed in 0.4-1.1s on flat/20/30/42deg descents,
climbs 30deg at full gas, no flips; the Hauler alone can't reverse up 42deg (it
creeps down at ~40px/s instead).

- **Brake brakes, then reverses** — on the ground the pedal brakes while the
  bike moves forward faster than `BRAKE_TO_REVERSE_SPEED`, and only then
  reverses, capped at `REVERSE_SPEED_FACTOR` of top speed. It used to just be a
  reverse motor at full power.
- **The brake is arcade, not tyre friction** (`Bike.brake`): it takes speed off
  the whole bike along its axis. A tyre brake pushes back below the centre of
  mass and somersaults the bike over the front — measured: strong enough to stop
  on a 20deg descent and nearly every vehicle flipped; weak enough not to, and
  none could stop. `BRAKE_DECEL` must beat gravity on the steepest descent.
- **Ground pitch is per-vehicle-weight, not a fraction of air torque**
  (`GROUND_PITCH_AUTHORITY`, `Bike.groundPitch`). As a fraction of
  `AIR_ROTATION_TORQUE` it coupled flip strength to ground wheelies and the
  light flippy bikes went over backward on FLAT ground under held gas. It also
  stops pushing past `GROUND_PITCH_MAX_ANGLE` from the line of TRAVEL (not the
  ground — so the drop rescue still works over a crest). No nose-dip while
  reversing (it stacked with reverse's own pitch and tipped bikes on descents).
- **Drive doesn't flip bikes by itself** (rig: within 2deg of level with ground
  pitch off), but drive force per unit weight matters — the Rocket Sled's was
  35% above the rest and any lift became a runaway wheelie; its MOTOR_TORQUE
  is 0.35 now. Reverse torque is split across both wheels (`REVERSE_TORQUE` is
  the total); gas is full torque per wheel.
- **Rig ground needs rounded corners.** A sharp flat-to-30deg corner launches
  bikes like a ramp (7 of 8 "flipped"); the real terrain eases its corners.
- Pedals are drawn in the HUD (`HUD.setPedals`) — display only; touch input is
  still Phaser's left/right screen halves underneath them.
- The JUMP button stays even though Hill Climb Racing has none: chart terrain
  gives no air without it (see "The bike" #7).

## Map sizing — the thing that is easy to get wrong

`TUNING.WORLD.MAP_WIDTH` (32000) is the ride-length knob — the user wants long
rides, keep it long. Height is NOT a constant any more: the generator fits it
per chart (MIN_HEIGHT..MAX_HEIGHT) so a typical day is TARGET_MEDIAN_SLOPE_DEG
steep. The old lesson still holds, just expressed through the fit: height is
sized against the BIKE, not against the width — scaling height with width makes
every feature huge relative to a bike that didn't grow (measured, back when it
was tried: 84% airborne, progress collapsed).

Terrain point spacing is fixed in world pixels (`TARGET_POINT_SPACING_PX`) so a
250-day year and a 1000-day era produce the same physical resolution; smoothing,
trend and corner-rounding spans are all given in world pixels for the same
reason.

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
