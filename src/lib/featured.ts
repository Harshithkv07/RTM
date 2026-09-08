/**
 * Weekly featured map.
 *
 * Deterministic from the date rather than served from anywhere — every player
 * on the same ISO week sees the same map highlighted, with no backend and no
 * clock skew problems beyond the device's own date.
 */

/** ISO-8601 week key, e.g. "2026-W07". Weeks start Monday. */
export function isoWeekKey(date: Date): string {
  // Shift to the Thursday of this week: ISO weeks are numbered by the year that
  // Thursday falls in, which is what makes year boundaries behave.
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = (d.getUTCDay() + 6) % 7; // Monday = 0
  d.setUTCDate(d.getUTCDate() - dayNum + 3);

  const isoYear = d.getUTCFullYear();
  const firstThursday = new Date(Date.UTC(isoYear, 0, 4));
  const firstDayNum = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstDayNum + 3);

  const week = 1 + Math.round((d.getTime() - firstThursday.getTime()) / (7 * 24 * 3600 * 1000));
  return `${isoYear}-W${String(week).padStart(2, "0")}`;
}

/** Stable index into a list of maps for the given week. */
export function featuredIndexForWeek(weekKey: string, count: number): number {
  if (count <= 0) return 0;
  let hash = 0;
  for (let i = 0; i < weekKey.length; i++) {
    hash = (hash * 31 + weekKey.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % count;
}

export function getFeaturedId(ids: string[], date: Date = new Date()): string | undefined {
  if (ids.length === 0) return undefined;
  return ids[featuredIndexForWeek(isoWeekKey(date), ids.length)];
}
