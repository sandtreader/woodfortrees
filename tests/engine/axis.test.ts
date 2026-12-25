import { describe, expect, it } from "vitest";
import type { Axis, FrequencyAxis, TimeAxis } from "../../src/engine";
import { indexAt, monthIndex, monthToMs, positionAt, shareAxis, sliceAxis, strideAxis, timeAt, YEAR_MS } from "../../src/engine/axis";
import { daily, DAY, dataset, monthly, uneven } from "./helpers";

const iso = (ms: number) => new Date(ms).toISOString();
const spectrum: FrequencyAxis = { kind: "frequency", start: 1, step: 1, total: 100, time: monthly(1979) as TimeAxis };

describe("months", () => {
  it("counts from January of year 0", () => {
    expect(monthIndex(0)).toBe(0);
    expect(monthIndex(1979)).toBe(1979 * 12);
    expect(monthIndex(1979, 6)).toBe(1979 * 12 + 5);
  });

  it("converts to ms, including years that Date.UTC would take as 19xx", () => {
    expect(monthToMs(monthIndex(1970))).toBe(0);
    expect(iso(monthToMs(monthIndex(1850, 12)))).toBe("1850-12-01T00:00:00.000Z");
    expect(iso(monthToMs(monthIndex(50, 3)))).toBe("0050-03-01T00:00:00.000Z");
  });
});

describe("timeAt and positionAt", () => {
  it("follows the calendar", () => {
    const axis = monthly(2024) as TimeAxis;
    expect(iso(timeAt(axis, 2))).toBe("2024-03-01T00:00:00.000Z");
    expect(positionAt(axis, 5)).toBeCloseTo(2024 + 5 / 12, 10);
  });

  it("handles fixed and uneven steps", () => {
    expect(iso(timeAt(daily("2024-02-28") as TimeAxis, 2))).toBe("2024-03-01T00:00:00.000Z");
    const axis = daily("2024-01-01");
    expect(positionAt(axis, 10) - positionAt(axis, 0)).toBeCloseTo((10 * DAY) / YEAR_MS, 10);
    const prices = uneven("2026-12-24", "2026-12-28");
    expect(iso(timeAt(prices as TimeAxis, 1))).toBe("2026-12-28T00:00:00.000Z");
    expect(positionAt(prices, 1) - positionAt(prices, 0)).toBeCloseTo((4 * DAY) / YEAR_MS, 10);
  });

  it("puts harmonics at their number", () => {
    expect(positionAt(spectrum, 4)).toBe(5);
  });
});

describe("sliceAxis and strideAxis", () => {
  it("moves the start, keeping the step", () => {
    expect(sliceAxis(monthly(1979), 6)).toEqual(monthly(1979, 7));
    expect(sliceAxis(daily("2024-01-01"), 3, 5)).toEqual(daily("2024-01-04"));
    expect(sliceAxis(spectrum, 2)).toEqual({ ...spectrum, start: 3 });
    expect(sliceAxis({ kind: "calendar", start: 24, step: 12 }, 2)).toEqual({ kind: "calendar", start: 48, step: 12 });
  });

  it("widens the step, keeping the start", () => {
    expect(strideAxis(monthly(1979), 12)).toEqual({ kind: "calendar", start: 1979 * 12, step: 12 });
    expect(strideAxis(daily("2024-01-01"), 7)).toEqual({ kind: "fixed", start: Date.parse("2024-01-01"), step: 7 * DAY });
    expect(strideAxis(spectrum, 2)).toEqual({ ...spectrum, step: 2 });
  });

  it("picks out uneven times", () => {
    const axis = uneven("2026-01-01", "2026-01-02", "2026-01-05", "2026-01-06", "2026-01-07");
    expect(sliceAxis(axis, 1, 3)).toEqual(uneven("2026-01-02", "2026-01-05"));
    expect(sliceAxis(axis, 3)).toEqual(uneven("2026-01-06", "2026-01-07"));
    expect(strideAxis(axis, 2)).toEqual(uneven("2026-01-01", "2026-01-05", "2026-01-07"));
  });
});

describe("indexAt", () => {
  const cases = (axis: Axis, count: number, expected: Record<string, number | undefined>) => {
    for (const [text, index] of Object.entries(expected)) {
      it(`"${text}" is ${index}`, () => expect(indexAt(axis, count, text)).toBe(index));
    }
  };

  describe("on months", () =>
    cases(monthly(1979), 120, {
      "1979": 0,
      "1970": 0,
      "1980": 12,
      " 1980 ": 12,
      "1980.0": 12,
      "2000": 120,
      "1979.5": 6,
      "1979.42": 6, // just after the start of June (.4167), so July is next, as on the old site
      "1980-03": 14,
      "1979-06-15": 6,
      "1979-06-01T00:00Z": 5,
    }));

  describe("on years", () => cases({ kind: "calendar", start: 1979 * 12, step: 12 }, 40, { "1980": 1, "1980-06": 2 }));

  describe("on minutes", () =>
    cases({ kind: "fixed", start: Date.parse("2026-12-01T09:00Z"), step: 60_000 }, 480, {
      "2026": 0,
      "2026-12-01T09:30": 30,
      "2026-12-01T09:30:00Z": 30,
      "2026-12-01T09:30:00.500Z": 31,
      "2026-12-02": 480,
    }));

  describe("on days", () => cases(daily("2020-01-01"), 1000, { "2020.5": 183, "2021": 366 }));

  describe("on uneven times", () =>
    cases(uneven("2026-01-02", "2026-01-05", "2026-01-06"), 3, { "2026-01-02": 0, "2026-01-03": 1, "2026-01-06": 2, "2027": 3 }));

  describe("on harmonics", () => cases(spectrum, 50, { "1": 0, "25": 24, "0": 0, "80": 50, "2026-01": undefined }));

  describe("with nonsense", () =>
    cases(monthly(1979), 120, { "": undefined, abc: undefined, "1979-13": undefined, "1979-02-30": undefined, "1979-06-01T25:00": undefined }));
});

describe("shareAxis", () => {
  const indices = (r: ReturnType<typeof shareAxis>) => r?.indices.map((i) => [...i]);

  it("finds the overlap", () => {
    const shared = shareAxis([dataset([1, 2, 3, 4], monthly(2000, 1)), dataset([5, 6, 7, 8], monthly(2000, 3))]);
    expect(shared?.axis).toEqual(monthly(2000, 3));
    expect(indices(shared)).toEqual([[2, 3], [0, 1]]);
  });

  it("matches uneven times one by one", () => {
    const shared = shareAxis([
      dataset([1, 2, 3], uneven("2026-01-01", "2026-01-02", "2026-01-05")),
      dataset([4, 5], uneven("2026-01-02", "2026-01-05")),
    ]);
    expect(shared?.axis).toEqual(uneven("2026-01-02", "2026-01-05"));
    expect(indices(shared)).toEqual([[1, 2], [0, 1]]);
  });

  it("is empty when they never overlap", () => {
    expect(indices(shareAxis([dataset([1], monthly(2000)), dataset([2], monthly(2001))]))).toEqual([[], []]);
  });

  it("refuses different steps, kinds and phases", () => {
    const yearly = (start: number): Axis => ({ kind: "calendar", start, step: 12 });
    expect(shareAxis([dataset([1, 2]), dataset([1, 2], yearly(2000 * 12))])).toBeUndefined();
    expect(shareAxis([dataset([1, 2]), dataset([1, 2], daily("2000-01-01"))])).toBeUndefined();
    expect(shareAxis([dataset([1, 2], yearly(24000)), dataset([1, 2], yearly(24006))])).toBeUndefined();
  });
});
