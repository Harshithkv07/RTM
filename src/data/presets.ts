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
    subtitle: "2023",
    story:
      "No slow build, no warning on the chart - a flat plateau, one short-seller report, and then the floor " +
      "simply isn't there. The rest of the year is the long climb back out of the hole.",
    ticker: "ADANI (illustrative)",
    period: "Dec 2022 - Nov 2023",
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
    subtitle: "2021",
    story:
      "Up 20x in three weeks on nothing but momentum and spite, then straight back down - and then it did it " +
      "twice more before the year was out. Spike, collapse, spike, collapse, drift.",
    ticker: "GME",
    period: "Jan 2021 - Dec 2021",
    dataFile: "/data/gamestop-squeeze-2021.json",
    recommendedDifficulty: "VOLATILE",
    heroColor: "#b026ff",
    terrainOverrides: {
      VOLATILITY_FACTOR: 6,
    },
  },
  {
    id: "gfc-2008",
    title: "The Great Financial Crisis",
    subtitle: "2007 - 2009",
    story:
      "The one everyone remembers. A quiet top in late 2007, then eighteen months of falling with no floor " +
      "in sight, and a bottom that only looked like a bottom afterwards.",
    ticker: "SPX",
    period: "Jan 2007 - Dec 2009",
    dataFile: "/data/gfc-2008.json",
    recommendedDifficulty: "STANDARD",
    heroColor: "#5b8def",
  },
  {
    id: "black-monday-1987",
    title: "Black Monday",
    subtitle: "October 1987",
    story:
      "A whole year of easy climbing, and then a single Monday takes back a fifth of the market. One day, " +
      "one cliff - the steepest single drop on this list.",
    ticker: "DJIA",
    period: "Jan 1987 - Dec 1987",
    dataFile: "/data/black-monday-1987.json",
    recommendedDifficulty: "VOLATILE",
    heroColor: "#ff4d4d",
    terrainOverrides: {
      // Barely smooth it: the whole point is that one day is a wall.
      SMOOTH_WINDOW: 2,
      MAX_SLOPE_DEG: 72,
    },
  },
  {
    id: "nikkei-bubble-1989",
    title: "The Lost Decade Begins",
    subtitle: "Nikkei, 1989 - 1990",
    story:
      "Japan's market peaks on the last trading day of the eighties and then simply never comes back. " +
      "You summit early on this one. Everything after is downhill, and it goes on and on.",
    ticker: "N225",
    period: "Jan 1989 - Dec 1990",
    dataFile: "/data/nikkei-bubble-1989.json",
    recommendedDifficulty: "CHILL",
    heroColor: "#e0607e",
    terrainOverrides: {
      // A long, sweeping bleed rather than chop — the drama is the duration.
      SMOOTH_WINDOW: 13,
      VOLATILITY_FACTOR: 1.1,
    },
  },
  {
    id: "bitcoin-2017",
    title: "The First Bitcoin Mania",
    subtitle: "2017 - 2018",
    story:
      "Twenty times up in a year, then eighty percent back down over the next one. A near-vertical climb " +
      "to the top of the world, and a very long way to fall.",
    ticker: "BTC-USD",
    period: "Jan 2017 - Dec 2018",
    dataFile: "/data/bitcoin-2017.json",
    recommendedDifficulty: "VOLATILE",
    heroColor: "#f7931a",
    terrainOverrides: {
      VOLATILITY_FACTOR: 2.4,
      MAX_SLOPE_DEG: 62,
    },
  },
  {
    id: "tesla-2020",
    title: "The Only Way Is Up",
    subtitle: "Tesla, 2020",
    story:
      "The rare ride that's mostly climb. One brief hole in March, then eight months of going up faster " +
      "than anyone could explain. Keep the front wheel down.",
    ticker: "TSLA",
    period: "Jan 2020 - Dec 2020",
    dataFile: "/data/tesla-2020.json",
    recommendedDifficulty: "STANDARD",
    heroColor: "#3ddc84",
    terrainOverrides: {
      VOLATILITY_FACTOR: 1.6,
    },
  },
];
