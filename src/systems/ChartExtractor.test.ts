import { describe, expect, it } from "vitest";
import { buildAllFixtures, buildFixture, renderChartFixture, CHART_STYLES } from "../lib/chartFixtures";
import {
  ChartExtractor,
  columnRuns,
  computeConfidence,
  confidenceBand,
  countGaps,
  cropImage,
  describeLineColor,
  detectLineColor,
  downscale,
  extractCurve,
  fillGaps,
  maskLine,
  rgbToHsv,
  smoothCurve,
  toPricePoints,
  type Mask,
  type RgbaImage,
} from "./ChartExtractor";

function solidImage(width: number, height: number, rgb: [number, number, number]): RgbaImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = rgb[0];
    data[i + 1] = rgb[1];
    data[i + 2] = rgb[2];
    data[i + 3] = 255;
  }
  return { width, height, data };
}

function maskFromRows(rows: string[]): Mask {
  const height = rows.length;
  const width = rows[0].length;
  const data = new Uint8Array(width * height);
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      data[y * width + x] = ch === "#" ? 1 : 0;
    });
  });
  return { width, height, data };
}

describe("rgbToHsv", () => {
  it("converts primaries to the expected hues", () => {
    expect(rgbToHsv(255, 0, 0).h).toBeCloseTo(0);
    expect(rgbToHsv(0, 255, 0).h).toBeCloseTo(120);
    expect(rgbToHsv(0, 0, 255).h).toBeCloseTo(240);
  });

  it("reports zero saturation for grays and zero value for black", () => {
    expect(rgbToHsv(128, 128, 128).s).toBe(0);
    expect(rgbToHsv(0, 0, 0).v).toBe(0);
  });
});

describe("cropImage", () => {
  it("returns the requested sub-rectangle", () => {
    const img = solidImage(10, 10, [10, 20, 30]);
    // Mark one pixel at (4,4) so we can confirm the origin lands correctly.
    const i = (4 * 10 + 4) * 4;
    img.data[i] = 200;

    const cropped = cropImage(img, { x: 4, y: 4, width: 3, height: 2 });
    expect(cropped.width).toBe(3);
    expect(cropped.height).toBe(2);
    expect(cropped.data[0]).toBe(200);
  });

  it("clamps rectangles that run past the image bounds", () => {
    const img = solidImage(10, 10, [0, 0, 0]);
    const cropped = cropImage(img, { x: 8, y: 8, width: 50, height: 50 });
    expect(cropped.width).toBe(2);
    expect(cropped.height).toBe(2);
  });
});

describe("downscale", () => {
  it("leaves images at or under the limit untouched", () => {
    const img = solidImage(100, 50, [1, 2, 3]);
    expect(downscale(img, 200)).toBe(img);
  });

  it("scales down preserving aspect ratio", () => {
    const img = solidImage(1000, 500, [1, 2, 3]);
    const out = downscale(img, 200);
    expect(out.width).toBe(200);
    expect(out.height).toBe(100);
  });
});

describe("detectLineColor", () => {
  it("finds the dominant chromatic hue and ignores the gray background", () => {
    const img = solidImage(200, 100, [240, 240, 240]);
    // Paint a red line across the middle.
    for (let x = 0; x < 200; x++) {
      const i = (50 * 200 + x) * 4;
      img.data[i] = 220;
      img.data[i + 1] = 30;
      img.data[i + 2] = 30;
    }

    const spec = detectLineColor(img);
    expect(spec.kind).toBe("hue");
    if (spec.kind === "hue") {
      expect(Math.min(spec.hueCenterDeg, 360 - spec.hueCenterDeg)).toBeLessThan(20);
    }
    expect(describeLineColor(spec)).toBe("red");
  });

  it("detects a fully bright saturated line by hue, not as monochrome", () => {
    // Regression: an upper value cutoff used to reject v=1.0 pixels as "near-white",
    // silently pushing bright lines (#40DCFF, #00FF00 …) into the luminance fallback.
    const img = solidImage(200, 100, [18, 22, 33]);
    for (let x = 0; x < 200; x++) {
      const i = (50 * 200 + x) * 4;
      img.data[i] = 64;
      img.data[i + 1] = 220;
      img.data[i + 2] = 255;
    }

    const spec = detectLineColor(img);
    expect(spec.kind).toBe("hue");
    expect(describeLineColor(spec)).toBe("cyan");
  });

  it("falls back to luminance for a monochrome chart", () => {
    const img = solidImage(200, 100, [245, 245, 245]);
    for (let x = 0; x < 200; x++) {
      const i = (50 * 200 + x) * 4;
      img.data[i] = 20;
      img.data[i + 1] = 20;
      img.data[i + 2] = 20;
    }

    const spec = detectLineColor(img);
    expect(spec.kind).toBe("luminance");
    if (spec.kind === "luminance") expect(spec.mode).toBe("dark");
  });
});

describe("maskLine", () => {
  it("masks only pixels within the hue tolerance", () => {
    const img = solidImage(3, 1, [255, 255, 255]);
    // px0 red, px1 green, px2 white
    img.data[0] = 220;
    img.data[1] = 20;
    img.data[2] = 20;
    img.data[4] = 20;
    img.data[5] = 200;
    img.data[6] = 20;

    const mask = maskLine(img, {
      kind: "hue",
      hueCenterDeg: 0,
      hueToleranceDeg: 18,
      minSaturation: 0.25,
      minValue: 0.18,
    });

    expect(Array.from(mask.data)).toEqual([1, 0, 0]);
  });
});

describe("columnRuns", () => {
  it("finds contiguous vertical runs", () => {
    const mask = maskFromRows(["#", "#", ".", "#"]);
    expect(columnRuns(mask, 0)).toEqual([
      { start: 0, end: 1 },
      { start: 3, end: 3 },
    ]);
  });
});

describe("extractCurve", () => {
  it("takes the centre of a thin stroke", () => {
    const mask = maskFromRows(["....", "....", "####", "....", "...."]);
    expect(extractCurve(mask)).toEqual([2, 2, 2, 2]);
  });

  it("takes the TOP of a tall run, so area-filled charts trace the line not the shading", () => {
    // Column is filled from y=1 all the way down — that's shading under a line at y=1.
    const mask = maskFromRows(["....", "####", "####", "####", "####"]);
    expect(extractCurve(mask)).toEqual([1, 1, 1, 1]);
  });

  it("marks empty columns as gaps", () => {
    const mask = maskFromRows(["#.#", "...", "..."]);
    expect(extractCurve(mask)).toEqual([0, null, 0]);
  });
});

describe("fillGaps", () => {
  it("linearly interpolates gaps within the limit", () => {
    expect(fillGaps([0, null, null, 30], 5)).toEqual([0, 10, 20, 30]);
  });

  it("leaves gaps wider than the limit alone", () => {
    const out = fillGaps([0, null, null, 30], 1);
    expect(out).toEqual([0, null, null, 30]);
  });

  it("leaves leading and trailing gaps alone (nothing to interpolate between)", () => {
    expect(fillGaps([null, 5, null], 5)).toEqual([null, 5, null]);
  });
});

describe("smoothCurve", () => {
  it("averages out single-pixel jitter while preserving nulls", () => {
    const out = smoothCurve([10, 20, 10, null, 10], 3);
    expect(out[1]).toBeCloseTo(40 / 3);
    expect(out[3]).toBeNull();
  });
});

describe("countGaps / computeConfidence", () => {
  it("counts each run of nulls once", () => {
    expect(countGaps([1, null, null, 2, null, 3])).toBe(2);
  });

  it("scores a complete, smooth curve near 1 and an empty one at 0", () => {
    const clean = Array.from({ length: 100 }, (_, i) => 50 + Math.sin(i / 10) * 5);
    expect(computeConfidence(clean, 200)).toBeGreaterThan(0.9);
    expect(computeConfidence(new Array(100).fill(null), 200)).toBe(0);
  });

  it("penalises a curve full of holes", () => {
    const holey = Array.from({ length: 100 }, (_, i) => (i % 3 === 0 ? 50 : null));
    expect(computeConfidence(holey, 200)).toBeLessThan(0.6);
  });
});

describe("confidenceBand", () => {
  it("maps to the plan's thresholds", () => {
    expect(confidenceBand(0.85)).toBe("good");
    expect(confidenceBand(0.55)).toBe("ok");
    expect(confidenceBand(0.2)).toBe("poor");
  });
});

describe("toPricePoints", () => {
  it("inverts y so the top of the image is a high price", () => {
    const points = toPricePoints([10, 90], 100);
    expect(points[0].price).toBeGreaterThan(points[1].price);
    expect(points).toEqual([
      { t: 0, price: 90 },
      { t: 1, price: 10 },
    ]);
  });
});

describe("ChartExtractor end-to-end against fixtures with known ground truth", () => {
  const extractor = new ChartExtractor();

  async function errorFor(fixtureId: string) {
    const fixture = buildFixture(fixtureId);
    const result = await extractor.extract(fixture.image, fixture.plotRect);

    // Crop width is under the downscale limit, so curve index i == absolute x - plotRect.x.
    expect(result.width).toBe(fixture.plotRect.width);

    let sumAbsError = 0;
    let compared = 0;
    result.curve.forEach((y, i) => {
      const truthY = fixture.truth[fixture.plotRect.x + i];
      if (y === null || truthY === null || truthY === undefined) return;
      sumAbsError += Math.abs(fixture.plotRect.y + y - truthY);
      compared++;
    });

    return {
      result,
      meanAbsErrorPx: compared > 0 ? sumAbsError / compared : Infinity,
      comparedFraction: compared / result.curve.length,
    };
  }

  for (const style of CHART_STYLES) {
    it(`recovers the line from "${style.label}" within a few pixels`, async () => {
      const { result, meanAbsErrorPx, comparedFraction } = await errorFor(style.id);

      expect(result.diagnostics.coveragePct).toBeGreaterThan(95);
      expect(comparedFraction).toBeGreaterThan(0.95);
      expect(meanAbsErrorPx).toBeLessThan(4);
    });
  }

  it("reports high confidence on at least four of the five styles", async () => {
    const results = await Promise.all(
      CHART_STYLES.map(async (s) => (await errorFor(s.id)).result.confidence)
    );
    const good = results.filter((c) => confidenceBand(c) === "good").length;
    expect(good).toBeGreaterThanOrEqual(4);
  });

  it("produces a price series whose shape tracks the source series", async () => {
    const { result } = await errorFor("dark-terminal");
    const prices = result.points.map((p) => p.price);

    // Extracted prices should span a meaningful range, not collapse to a flat line.
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    expect(max - min).toBeGreaterThan(result.height * 0.3);
  });

  it("returns low confidence for an image with no chart in it", async () => {
    const blank = renderChartFixture({
      ...CHART_STYLES[0],
      line: CHART_STYLES[0].bg,
      grid: undefined,
      axisFurniture: false,
    });
    const result = await extractor.extract(blank.image, blank.plotRect);
    expect(confidenceBand(result.confidence)).not.toBe("good");
  });

  it("handles all five fixtures without throwing", async () => {
    for (const fixture of buildAllFixtures()) {
      const result = await extractor.extract(fixture.image, fixture.plotRect);
      expect(result.points.length).toBeGreaterThan(0);
    }
  });
});
