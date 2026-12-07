import { TUNING } from "../config/tuning";
import type { TerrainPoint } from "./TerrainGenerator";
import { groundYAt } from "./TerrainQuery";

export interface CoinPlacement {
  x: number;
  y: number;
  /** Air coins sit along the path off a crest and only pay out if you jump for them. */
  air: boolean;
}

export interface CoinLayout {
  spacingPx: number;
  heightPx: number;
  arcMinDropPx: number;
  arcLookaheadPx: number;
  /** Launch speed the air arcs are drawn for (px/s) — a committed but not reckless run. */
  arcSpeedPxPerSec: number;
  /** World gravity in px/s². Matter's gravity value runs at its 0.001 scale. */
  gravityPxPerSec2: number;
  /** Coins keep this far off the ground at minimum. */
  minClearancePx: number;
  /** No coins before this x — the bike needs a moment to get going. */
  startX: number;
  /** ...or within this distance of the finish. */
  endMarginPx: number;
}

export const DEFAULT_COIN_LAYOUT: CoinLayout = {
  spacingPx: TUNING.COINS.SPACING_PX,
  heightPx: TUNING.COINS.HEIGHT_PX,
  arcMinDropPx: TUNING.COINS.AIR_ARC_MIN_DROP_PX,
  arcLookaheadPx: TUNING.COINS.AIR_ARC_LOOKAHEAD_PX,
  arcSpeedPxPerSec: 330,
  gravityPxPerSec2: TUNING.WORLD.GRAVITY_Y * 1000,
  minClearancePx: 50,
  startX: 600,
  endMarginPx: 250,
};

const ARC_OFFSETS_PX = [70, 150, 230];
const CREST_WINDOW_PX = 220;
const CREST_SCAN_STEP_PX = 40;
/**
 * The true peak usually falls between scan points, so a crest is "nothing
 * nearby is higher by more than this" rather than strictly the highest sample.
 */
const CREST_TOLERANCE_PX = 6;
/** Chassis sits roughly this high above the line the wheels roll on. */
const RIDE_HEIGHT_PX = 60;

function highestPointNear(points: TerrainPoint[], x: number, radius: number): TerrainPoint {
  let best: TerrainPoint = { x, y: groundYAt(points, x) };
  for (const p of points) {
    if (p.x < x - radius) continue;
    if (p.x > x + radius) break;
    if (p.y < best.y) best = p;
  }
  return best;
}

/**
 * Lays coins out along the terrain: a steady trail just above the ground, plus
 * a short arc over every crest that drops away — the ballistic path a bike
 * leaving that crest at a decent speed would actually fly. Deterministic, so a
 * map's coin count is a fixed target players can chase.
 */
export function placeCoins(points: TerrainPoint[], layout: CoinLayout = DEFAULT_COIN_LAYOUT): CoinPlacement[] {
  if (points.length < 2) return [];
  const endX = points[points.length - 1].x - layout.endMarginPx;
  const coins: CoinPlacement[] = [];

  // Air arcs first, so the ground trail can step around them.
  const arcSpans: [number, number][] = [];
  let lastCrestX = -Infinity;
  for (let x = layout.startX; x < endX - layout.arcLookaheadPx; x += CREST_SCAN_STEP_PX) {
    if (x - lastCrestX < layout.arcLookaheadPx) continue;
    const y = groundYAt(points, x);

    let isCrest = true;
    for (let dx = -CREST_WINDOW_PX; dx <= CREST_WINDOW_PX; dx += CREST_SCAN_STEP_PX) {
      if (groundYAt(points, x + dx) < y - CREST_TOLERANCE_PX) {
        isCrest = false;
        break;
      }
    }
    if (!isCrest) continue;

    // The scan only says "a crest is near here"; the arc has to launch from the
    // actual top, or it starts early and every coin lands inside the downslope.
    const crest = highestPointNear(points, x, CREST_WINDOW_PX);

    const drop = groundYAt(points, crest.x + layout.arcLookaheadPx) - crest.y;
    if (drop < layout.arcMinDropPx) continue;

    lastCrestX = crest.x;
    for (const d of ARC_OFFSETS_PX) {
      const t = d / layout.arcSpeedPxPerSec;
      const flightY = crest.y - RIDE_HEIGHT_PX + 0.5 * layout.gravityPxPerSec2 * t * t;
      const cx = crest.x + d;
      if (flightY > groundYAt(points, cx) - layout.minClearancePx) continue;
      coins.push({ x: cx, y: flightY, air: true });
    }
    arcSpans.push([crest.x - layout.spacingPx / 2, crest.x + layout.arcLookaheadPx]);
  }

  for (let x = layout.startX; x <= endX; x += layout.spacingPx) {
    if (arcSpans.some(([a, b]) => x >= a && x <= b)) continue;
    coins.push({ x, y: groundYAt(points, x) - layout.heightPx, air: false });
  }

  return coins.sort((a, b) => a.x - b.x);
}
