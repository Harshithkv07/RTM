import { TUNING } from "../config/tuning";
import type { TerrainPreset } from "../systems/TerrainGenerator";

export type DifficultyName = "CHILL" | "STANDARD" | "VOLATILE";

export type TerrainOverrides = Partial<TerrainPreset>;

export interface Preset {
  id: string;
  title: string;
  subtitle: string;
  story: string;
  ticker: string;
  period: string;
  dataFile: string;
  recommendedDifficulty: DifficultyName;
  heroColor: string;
  terrainOverrides?: TerrainOverrides;
}

export function resolveTerrainParams(preset: Preset, difficulty?: DifficultyName): TerrainPreset {
  return { ...TUNING.TERRAIN[difficulty ?? preset.recommendedDifficulty], ...preset.terrainOverrides };
}

export const PRESETS: Preset[] = [
  {
    id: "1929-crash",
    title: "The Great Crash",
    subtitle: "Wall Street, 1929",
    story:
      "Three years of climbing greed end in a single autumn. Ride the long, giddy ascent to the 1929 peak, " +
      "then drop off the edge into a valley that doesn't bottom out for years.",
    ticker: "DJIA",
    period: "Jan 1928 - Dec 1930",
    dataFile: "/data/1929-crash.json",
    recommendedDifficulty: "STANDARD",
    heroColor: "#c9a227",
    terrainOverrides: {
      SMOOTH_WINDOW: 15,
      VOLATILITY_FACTOR: 1.2,
    },
  },
  {
    id: "dotcom-bubble",
    title: "Dot-Com Bubble",
    subtitle: "1999 - 2002",
    story:
      "Every chart went up and to the right until it didn't. Climb the steepest, giddiest tech rally in " +
      "history, then survive the two-year unwind that erased most of it.",
    ticker: "IXIC",
    period: "Jan 1999 - Dec 2002",
    dataFile: "/data/dotcom-bubble.json",
    recommendedDifficulty: "STANDARD",
    heroColor: "#00c2cb",
    terrainOverrides: {
      MAX_SLOPE_DEG: 55,
    },
  },
  {
    id: "covid-crash-2020",
    title: "COVID Crash & Rebound",
    subtitle: "Feb - Aug 2020",
    story:
      "One of the fastest crashes ever recorded, and one of the fastest recoveries. Plunge over a cliff in " +
      "five weeks flat, then climb it right back before the year is out.",
    ticker: "SPX",
    period: "Feb 2020 - Aug 2020",
    dataFile: "/data/covid-crash-2020.json",
    recommendedDifficulty: "VOLATILE",
    heroColor: "#ff6b35",
    terrainOverrides: {
      MAX_SLOPE_DEG: 70,
    },
  },
  {
    id: "adani-wipeout-2023",
    title: "Adani Wipeout",
    subtitle: "January 2023",
    story:
      "No slow build, no warning signs on the chart - just one report and then one cliff. This is the " +
      "shortest ride in the pack, and the most sudden.",
    ticker: "ADANI (illustrative)",
    period: "Dec 2022 - Feb 2023",
    dataFile: "/data/adani-wipeout-2023.json",
    recommendedDifficulty: "VOLATILE",
    heroColor: "#e63946",
    terrainOverrides: {
      SMOOTH_WINDOW: 2,
      MAX_SLOPE_DEG: 75,
    },
  },
  {
    id: "gamestop-squeeze-2021",
    title: "GameStop Squeeze",
    subtitle: "January 2021",
    story:
      "A stock that went up 28x in three weeks on nothing but momentum and spite, then gave almost all of " +
      "it back before February. Spike, spike, spike, chaos, collapse.",
    ticker: "GME",
    period: "Jan 2021 - Feb 2021",
    dataFile: "/data/gamestop-squeeze-2021.json",
    recommendedDifficulty: "VOLATILE",
    heroColor: "#b026ff",
    terrainOverrides: {
      VOLATILITY_FACTOR: 6,
    },
  },
];
