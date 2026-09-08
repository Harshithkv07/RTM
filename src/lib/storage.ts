export interface Settings {
  sound: boolean;
  haptics: boolean;
}

export interface Totals {
  totalDistance: number;
  totalCrashes: number;
}

const KEYS = {
  BEST_SCORES: "rtm.bestScores",
  TOTALS: "rtm.totals",
  SETTINGS: "rtm.settings",
  SELECTED_VEHICLE: "rtm.selectedVehicle",
  COMPLETED_MAPS: "rtm.completedMaps",
} as const;

const DEFAULT_SETTINGS: Settings = { sound: true, haptics: true };
const DEFAULT_TOTALS: Totals = { totalDistance: 0, totalCrashes: 0 };

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);

    // Arrays must be returned as-is; spreading one into an object fallback would
    // turn ["a"] into {0:"a"}. Objects still merge so a stored value written by
    // an older build picks up any newly-added fields.
    if (Array.isArray(fallback)) return (Array.isArray(parsed) ? parsed : fallback) as T;
    if (parsed && typeof parsed === "object") return { ...fallback, ...parsed };
    return fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // localStorage unavailable (private mode, quota, etc.) - fail silently, non-critical.
  }
}

function bestScoreKey(presetId: string, difficulty: string): string {
  return `${presetId}:${difficulty}`;
}

export function getBestScore(presetId: string, difficulty: string): number | undefined {
  const scores = readJson<Record<string, number>>(KEYS.BEST_SCORES, {});
  return scores[bestScoreKey(presetId, difficulty)];
}

export function getBestScoreForPreset(presetId: string): number | undefined {
  const scores = readJson<Record<string, number>>(KEYS.BEST_SCORES, {});
  const matches = Object.entries(scores)
    .filter(([key]) => key.startsWith(`${presetId}:`))
    .map(([, score]) => score);
  return matches.length > 0 ? Math.max(...matches) : undefined;
}

export function recordScore(presetId: string, difficulty: string, score: number): boolean {
  const scores = readJson<Record<string, number>>(KEYS.BEST_SCORES, {});
  const key = bestScoreKey(presetId, difficulty);
  const isNewBest = score > (scores[key] ?? 0);
  if (isNewBest) {
    scores[key] = score;
    writeJson(KEYS.BEST_SCORES, scores);
  }
  return isNewBest;
}

export function getTotals(): Totals {
  return readJson(KEYS.TOTALS, DEFAULT_TOTALS);
}

export function addToTotals(distance: number, crashes: number): void {
  const totals = getTotals();
  writeJson(KEYS.TOTALS, {
    totalDistance: totals.totalDistance + distance,
    totalCrashes: totals.totalCrashes + crashes,
  });
}

export function getSettings(): Settings {
  return readJson(KEYS.SETTINGS, DEFAULT_SETTINGS);
}

export function setSettings(partial: Partial<Settings>): Settings {
  const merged = { ...getSettings(), ...partial };
  writeJson(KEYS.SETTINGS, merged);
  return merged;
}

export function getSelectedVehicleId(): string | undefined {
  try {
    return localStorage.getItem(KEYS.SELECTED_VEHICLE) ?? undefined;
  } catch {
    return undefined;
  }
}

export function setSelectedVehicleId(id: string): void {
  try {
    localStorage.setItem(KEYS.SELECTED_VEHICLE, id);
  } catch {
    // non-critical
  }
}

/** Map ids the player has ridden to the end — drives vehicle unlocks. */
export function getCompletedMaps(): string[] {
  return readJson<string[]>(KEYS.COMPLETED_MAPS, []);
}

export function recordMapCompleted(presetId: string): void {
  const done = getCompletedMaps();
  if (done.includes(presetId)) return;
  writeJson(KEYS.COMPLETED_MAPS, [...done, presetId]);
}

export function resetProgress(): void {
  try {
    localStorage.removeItem(KEYS.BEST_SCORES);
    localStorage.removeItem(KEYS.TOTALS);
    localStorage.removeItem(KEYS.COMPLETED_MAPS);
    localStorage.removeItem(KEYS.SELECTED_VEHICLE);
  } catch {
    // non-critical
  }
}
