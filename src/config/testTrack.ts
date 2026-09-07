export interface TrackPoint {
  x: number;
  y: number;
}

const SPACING = 20;
export const GROUND_Y = 300;

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function last(points: TrackPoint[]): TrackPoint {
  return points[points.length - 1];
}

function flat(startX: number, startY: number, length: number): TrackPoint[] {
  const count = Math.round(length / SPACING);
  const points: TrackPoint[] = [];
  for (let i = 0; i <= count; i++) {
    points.push({ x: startX + i * SPACING, y: startY });
  }
  return points;
}

function slope(startX: number, startY: number, length: number, angleDeg: number, dir: "up" | "down"): TrackPoint[] {
  const count = Math.round(length / SPACING);
  const angleRad = degToRad(angleDeg);
  const sign = dir === "up" ? -1 : 1;
  const points: TrackPoint[] = [];
  for (let i = 0; i <= count; i++) {
    const dx = i * SPACING;
    points.push({ x: startX + dx, y: startY + sign * dx * Math.tan(angleRad) });
  }
  return points;
}

function rollingHills(startX: number, startY: number, length: number, bumps: number, maxAmplitude: number): TrackPoint[] {
  const count = Math.round(length / SPACING);
  const points: TrackPoint[] = [];
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const amplitude = maxAmplitude * t;
    const y = startY - Math.sin(t * Math.PI * bumps) * amplitude;
    points.push({ x: startX + i * SPACING, y });
  }
  return points;
}

function quarterPipe(startX: number, startY: number, length: number, riseHeight: number): TrackPoint[] {
  const count = Math.round(length / SPACING);
  const points: TrackPoint[] = [];
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const eased = Math.pow(t, 2.2);
    points.push({ x: startX + i * SPACING, y: startY - eased * riseHeight });
  }
  return points;
}

function buildTestTrack(): TrackPoint[][] {
  const segments: TrackPoint[][] = [];

  const flatStart = flat(0, GROUND_Y, 500);
  segments.push(flatStart);

  const hills = rollingHills(last(flatStart).x, last(flatStart).y, 800, 3, 120);
  segments.push(hills);

  const ramp = quarterPipe(last(hills).x, last(hills).y, 200, 260);
  segments.push(ramp);

  const LAUNCH_GAP = 60;
  const landingStart = { x: last(ramp).x + LAUNCH_GAP, y: GROUND_Y };
  const landing = flat(landingStart.x, landingStart.y, 500);
  segments.push(landing);

  const uphill = slope(last(landing).x, last(landing).y, 500, 35, "up");
  segments.push(uphill);

  const downhill = slope(last(uphill).x, last(uphill).y, 500, 40, "down");
  segments.push(downhill);

  const PIT_GAP = 200;
  const finalStart = { x: last(downhill).x + PIT_GAP, y: last(downhill).y };
  const finalRolling = rollingHills(finalStart.x, finalStart.y, 1600, 5, 80);
  segments.push(finalRolling);

  return segments;
}

export const TEST_TRACK_SEGMENTS: TrackPoint[][] = buildTestTrack();
