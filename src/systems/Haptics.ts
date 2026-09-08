import { getSettings } from "../lib/storage";

export function vibrate(pattern: number | readonly number[]): void {
  if (!getSettings().haptics) return;
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
  navigator.vibrate(Array.isArray(pattern) ? [...pattern] : (pattern as number));
}

export const HapticPatterns = {
  CRASH: [40, 30, 60],
  BIG_LANDING: 50,
  SCENE_CHANGE: 15,
} as const;
