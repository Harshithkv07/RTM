// Downloads real daily closes for every map from Yahoo Finance's chart API and
// writes them to public/data/<id>.json. Run once, commit the output — the game
// never talks to a market-data service at runtime.
//
//   node scripts/fetch-market-data.mjs            # all maps
//   node scripts/fetch-market-data.mjs gfc-2008   # just one
//
// Yahoo only serves the Dow from 1992, so the two pre-1992 US maps (1929 and
// 1987) use the S&P 500, which Yahoo carries back to late 1927. Closes are
// split-adjusted by Yahoo; `priceScale` undoes a split where the adjusted
// numbers would contradict the prices people remember (GME's 2022 4:1 split
// turns the famous $347 close into $87).

import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "data");

const MAPS = [
  {
    id: "1929-crash",
    symbol: "^GSPC",
    ticker: "SPX",
    period: "Jan 1928 - Dec 1930",
    from: "1928-01-01",
    to: "1930-12-31",
  },
  {
    id: "dotcom-bubble",
    symbol: "^IXIC",
    ticker: "NASDAQ",
    period: "Jan 1999 - Dec 2002",
    from: "1999-01-01",
    to: "2002-12-31",
  },
  {
    id: "covid-crash-2020",
    symbol: "^GSPC",
    ticker: "SPX",
    period: "Jan 2020 - Dec 2020",
    from: "2020-01-01",
    to: "2020-12-31",
  },
  {
    id: "adani-wipeout-2023",
    symbol: "ADANIENT.NS",
    ticker: "ADANIENT",
    period: "Dec 2022 - Nov 2023",
    from: "2022-12-01",
    to: "2023-11-30",
    currency: "INR",
  },
  {
    id: "gamestop-squeeze-2021",
    symbol: "GME",
    ticker: "GME",
    period: "Jan 2021 - Dec 2021",
    from: "2021-01-01",
    to: "2021-12-31",
    priceScale: 4,
    scaleNote: "Shown at pre-split prices (Yahoo's split-adjusted closes x4, undoing the July 2022 4:1 split).",
  },
  {
    id: "gfc-2008",
    symbol: "^GSPC",
    ticker: "SPX",
    period: "Jan 2007 - Dec 2009",
    from: "2007-01-01",
    to: "2009-12-31",
  },
  {
    id: "black-monday-1987",
    symbol: "^GSPC",
    ticker: "SPX",
    period: "Jan 1987 - Dec 1987",
    from: "1987-01-01",
    to: "1987-12-31",
  },
  {
    id: "nikkei-bubble-1989",
    symbol: "^N225",
    ticker: "N225",
    period: "Jan 1989 - Dec 1990",
    from: "1989-01-01",
    to: "1990-12-31",
    currency: "JPY",
  },
  {
    id: "bitcoin-2017",
    symbol: "BTC-USD",
    ticker: "BTC-USD",
    period: "Jan 2017 - Dec 2018",
    from: "2017-01-01",
    to: "2018-12-31",
  },
  {
    id: "tesla-2020",
    symbol: "TSLA",
    ticker: "TSLA",
    period: "Jan 2020 - Dec 2020",
    from: "2020-01-01",
    to: "2020-12-31",
    scaleNote: "Split-adjusted closes (the Aug 2020 5:1 and Aug 2022 3:1 splits are folded in).",
  },
];

function toEpoch(date) {
  return Math.floor(Date.parse(`${date}T00:00:00Z`) / 1000);
}

async function fetchCloses(map) {
  const period1 = toEpoch(map.from);
  const period2 = toEpoch(map.to) + 86400;
  const url =
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(map.symbol)}` +
    `?period1=${period1}&period2=${period2}&interval=1d`;

  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!res.ok) throw new Error(`${map.id}: HTTP ${res.status}`);
  const json = await res.json();
  const result = json?.chart?.result?.[0];
  if (!result) throw new Error(`${map.id}: no result (${JSON.stringify(json?.chart?.error)})`);

  const times = result.timestamp ?? [];
  const closes = result.indicators?.quote?.[0]?.close ?? [];
  const scale = map.priceScale ?? 1;

  const data = [];
  for (let i = 0; i < times.length; i++) {
    const close = closes[i];
    // Yahoo pads holidays and halts with nulls — drop them rather than inventing a value.
    if (close === null || close === undefined || !Number.isFinite(close)) continue;
    data.push({ t: times[i], price: Math.round(close * scale * 100) / 100 });
  }
  return { data, currency: result.meta?.currency ?? map.currency ?? "USD" };
}

async function main() {
  const only = process.argv[2];
  const targets = only ? MAPS.filter((m) => m.id === only) : MAPS;
  if (targets.length === 0) throw new Error(`unknown map id: ${only}`);

  for (const map of targets) {
    const { data, currency } = await fetchCloses(map);
    if (data.length < 50) throw new Error(`${map.id}: only ${data.length} closes — refusing to write`);

    const file = {
      ticker: map.ticker,
      period: map.period,
      synthetic: false,
      source: `Yahoo Finance (${map.symbol}), daily closes`,
      currency,
      note: map.scaleNote ?? "Real daily closes.",
      data,
    };
    await writeFile(join(OUT_DIR, `${map.id}.json`), JSON.stringify(file) + "\n");

    const prices = data.map((d) => d.price);
    console.log(
      `${map.id.padEnd(24)} ${String(data.length).padStart(4)} closes  ` +
        `${Math.min(...prices)} .. ${Math.max(...prices)} ${currency}`
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
