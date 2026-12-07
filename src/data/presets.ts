import { TUNING } from "../config/tuning";
import type { TerrainParams } from "../systems/TerrainGenerator";
import type { Difficulty } from "../systems/TerrainQuery";

export type TerrainOverrides = Partial<TerrainParams>;

export interface Preset {
  id: string;
  title: string;
  subtitle: string;
  story: string;
  ticker: string;
  period: string;
  /** Real daily closes, written by scripts/fetch-market-data.mjs. */
  dataFile: string;
  /**
   * Read off the generated terrain (rateTerrain), never picked by hand —
   * presets.test.ts regenerates every map and fails if this label drifts.
   */
  difficulty: Difficulty;
  heroColor: string;
  terrainOverrides?: TerrainOverrides;
}

export function resolveTerrainParams(preset: Preset): TerrainParams {
  return { ...TUNING.TERRAIN, ...preset.terrainOverrides };
}

export const PRESETS: Preset[] = [
  {
    id: "1929-crash",
    title: "The Great Crash",
    subtitle: "Wall Street, 1929",
    story:
      "Three years of climbing greed end in a single autumn. Ride the long, giddy ascent to the 1929 peak, " +
      "then drop off the edge into a valley that doesn't bottom out for years.",
    ticker: "SPX",
    period: "Jan 1928 - Dec 1930",
    dataFile: "/data/1929-crash.json",
    difficulty: "EASY",
    heroColor: "#c9a227",
  },
  {
    id: "dotcom-bubble",
    title: "Dot-Com Bubble",
    subtitle: "1999 - 2002",
    story:
      "Every chart went up and to the right until it didn't. Climb the steepest, giddiest tech rally in " +
      "history, then survive the two-year unwind that erased most of it.",
    ticker: "NASDAQ",
    period: "Jan 1999 - Dec 2002",
    dataFile: "/data/dotcom-bubble.json",
    difficulty: "MEDIUM",
    heroColor: "#00c2cb",
  },
  {
    id: "covid-crash-2020",
    title: "COVID Crash & Rebound",
    subtitle: "2020",
    story:
      "One of the fastest crashes ever recorded, and one of the fastest recoveries. Plunge over a cliff in " +
      "five weeks flat, then climb it right back before the year is out.",
    ticker: "SPX",
    period: "Jan 2020 - Dec 2020",
    dataFile: "/data/covid-crash-2020.json",
    difficulty: "MEDIUM",
    heroColor: "#ff6b35",
  },
  {
    id: "adani-wipeout-2023",
    title: "Adani Wipeout",
    subtitle: "2023",
    story:
      "No slow build, no warning on the chart - a flat plateau, one short-seller report, and then the floor " +
      "simply isn't there. The rest of the year is the long climb back out of the hole.",
    ticker: "ADANIENT",
    period: "Dec 2022 - Nov 2023",
    dataFile: "/data/adani-wipeout-2023.json",
    difficulty: "HARD",
    heroColor: "#e63946",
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
    difficulty: "INSANE",
    heroColor: "#b026ff",
    terrainOverrides: {
      // The squeeze is one unbroken climb, and at the shared 30° cap it is a
      // six-minute grind on its own — twice any other map. A gentler cap makes
      // the ramp longer but rideable at speed, which is the right trade for the
      // one map whose whole story is a vertical line.
      MAX_CLIMB_DEG: 22,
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
    difficulty: "EASY",
    heroColor: "#5b8def",
  },
  {
    id: "black-monday-1987",
    title: "Black Monday",
    subtitle: "October 1987",
    story:
      "A whole year of easy climbing, and then a single Monday takes back a fifth of the market. One day, " +
      "one cliff - still the worst single day the market has ever had.",
    ticker: "SPX",
    period: "Jan 1987 - Dec 1987",
    dataFile: "/data/black-monday-1987.json",
    difficulty: "MEDIUM",
    heroColor: "#ff4d4d",
  },
  {
    id: "nikkei-bubble-1989",
    title: "The Lost Decade Begins",
    subtitle: "Nikkei, 1989 - 1990",
    story:
      "Japan's market peaks on the last trading day of the eighties and then simply never comes back. " +
      "Climb all of 1989 to the summit - everything after that is downhill, and it goes on and on.",
    ticker: "N225",
    period: "Jan 1989 - Dec 1990",
    dataFile: "/data/nikkei-bubble-1989.json",
    difficulty: "MEDIUM",
    heroColor: "#e0607e",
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
    difficulty: "INSANE",
    heroColor: "#f7931a",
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
    difficulty: "MEDIUM",
    heroColor: "#3ddc84",
  },
];
