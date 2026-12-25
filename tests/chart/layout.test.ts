import { describe, expect, it } from "vitest";
import { layoutChart, readingAt, type ChartLayout } from "../../src/chart/layout";
import { monthIndex, monthToMs, type Axis, type Dataset } from "../../src/engine";
import { lines, series } from "./helpers";

const WIDTH = 800;
const HEIGHT = 400;
const layout = (...datasets: Dataset[]): ChartLayout => layoutChart(datasets, WIDTH, HEIGHT)!;
const monthly = (year: number): Axis => ({ kind: "calendar", start: monthIndex(year), step: 1 });
const labels = (ticks: { label: string }[]) => ticks.map((t) => t.label);
const ramp = (length: number) => Array.from({ length }, (_, i) => i);

describe("the curves", () => {
  it("fill the width of the plot and stay inside it", () => {
    const { curves, plot } = layout(series([0, 5, 2, 8]));
    const [line] = lines(curves[0]!);
    expect(line).toHaveLength(4);
    expect(line![0]![0]).toBeCloseTo(plot.left, 0);
    expect(line![3]![0]).toBeCloseTo(plot.right, 0);
    for (const [x, y] of line!) {
      expect(x).toBeGreaterThanOrEqual(plot.left - 0.1);
      expect(x).toBeLessThanOrEqual(plot.right + 0.1);
      expect(y).toBeGreaterThanOrEqual(plot.top - 0.1);
      expect(y).toBeLessThanOrEqual(plot.bottom + 0.1);
    }
    expect(line![3]![1]).toBeLessThan(line![0]![1]); // up the page is higher
    expect(plot.right).toBeLessThanOrEqual(WIDTH);
    expect(plot.bottom).toBeLessThan(HEIGHT);
  });

  it("line up by time, not by sample", () => {
    const { curves, plot } = layout(series(ramp(25), monthly(2000)), series([1, 2, 3], { kind: "calendar", start: monthIndex(2001), step: 6 }));
    const [first, last] = [lines(curves[1]!)[0]![0]!, lines(curves[1]!)[0]![2]!];
    expect(first[0]).toBeCloseTo(plot.left + ((plot.right - plot.left) * 366) / 731, 0);
    expect(last[0]).toBeCloseTo(plot.right, 0);
  });

  it("break at gaps, and show a sample on its own as a dot", () => {
    const { curves } = layout(series([1, 2, NaN, 3, NaN, 4, 5]));
    const parts = lines(curves[0]!);
    expect(parts.map((p) => p.length)).toEqual([2, 2, 2]);
    expect(parts[1]![0]).toEqual(parts[1]![1]);
  });

  it("have no path if there is nothing to draw", () => {
    expect(layout(series([1, 2]), series([NaN, NaN])).curves[1]).toBe("");
    expect(layoutChart([], WIDTH, HEIGHT)).toBeUndefined();
    expect(layoutChart([series([NaN])], WIDTH, HEIGHT)).toBeUndefined();
  });

  it("cope with one sample, or all the same", () => {
    for (const values of [[5], [5, 5, 5], [0, 0]]) {
      const { curves, plot } = layout(series(values));
      for (const [x, y] of lines(curves[0]!).flat()) {
        expect(x).toBeGreaterThanOrEqual(plot.left);
        expect(y).toBeGreaterThan(plot.top);
        expect(y).toBeLessThan(plot.bottom);
      }
    }
  });

  it("are thinned when long, keeping every peak", () => {
    const values = new Float64Array(1_000_000).map((_, i) => Math.sin(i / 50_000));
    values[123_456] = 9;
    values[654_321] = -9;
    const { curves, plot } = layout(series(values, { kind: "fixed", start: 0, step: 1000 }));
    const points = lines(curves[0]!).flat();
    expect(points.length).toBeLessThan(5 * WIDTH);
    const x = (i: number) => plot.left + ((plot.right - plot.left) * i) / 999_999;
    const highest = points.reduce((a, b) => (b[1] < a[1] ? b : a));
    const lowest = points.reduce((a, b) => (b[1] > a[1] ? b : a));
    expect(Math.abs(highest[0] - x(123_456))).toBeLessThan(1.5);
    expect(Math.abs(lowest[0] - x(654_321))).toBeLessThan(1.5);
    for (let i = 1; i < points.length; i++) expect(points[i]![0]).toBeGreaterThanOrEqual(points[i - 1]![0]);
  });

  it("keep their gaps when thinned", () => {
    const values = Float64Array.from({ length: 100_000 }, (_, i) => (i > 40_000 && i < 60_000 ? NaN : i % 7));
    expect(lines(layout(series(values, { kind: "fixed", start: 0, step: 1000 })).curves[0]!)).toHaveLength(2);
  });
});

describe("the time axis", () => {
  const over = (start: number, step: number, n: number) => labels(layout(series(ramp(n), { kind: "fixed", start, step })).xTicks);
  const at = Date.parse("2026-03-01T00:00:00Z");

  it("counts in round years over centuries", () => {
    const { xTicks, plot } = layout(series(ramp(2122), monthly(1850)));
    for (const label of labels(xTicks)) expect(label).toMatch(/^\d{3}0$/);
    expect(xTicks.length).toBeGreaterThanOrEqual(5);
    const year = xTicks.find((t) => t.label === "1900")!;
    const share = (monthToMs(monthIndex(1900)) - monthToMs(monthIndex(1850))) / (monthToMs(monthIndex(1850) + 2121) - monthToMs(monthIndex(1850)));
    expect(year.at).toBeCloseTo(plot.left + share * (plot.right - plot.left), 0);
  });

  it("names months over a year or two, with the year at each January", () => {
    const found = labels(layout(series(ramp(14), monthly(2000))).xTicks);
    expect(found).toContain("2001");
    expect(found.some((l) => ["Apr", "Jul", "Oct"].includes(l))).toBe(true);
  });

  it("puts the year on its first label if there is no January to show it", () => {
    const months = labels(layout(series(ramp(8), { kind: "calendar", start: monthIndex(2026, 4), step: 1 })).xTicks);
    expect(months[0]).toMatch(/^[A-Z][a-z]{2} 2026$/);
    for (const label of months.slice(1)) expect(label).toMatch(/^[A-Z][a-z]{2}$/);
    expect(over(at, 86_400_000, 30)[0]).toMatch(/ Mar 2026$/);
    expect(labels(layout(series(ramp(14), monthly(2000))).xTicks).join()).not.toMatch(/[a-z] 200/);
  });

  it("gives dates over weeks, and times over hours", () => {
    expect(over(at, 86_400_000, 30)).toContain("8 Mar");
    expect(over(at + 9 * 3_600_000, 60_000, 180)).toContain("10:00");
    for (const label of over(at, 10, 1000)) expect(label).toMatch(/^00:00:\d\d$/);
  });

  it("keeps its labels apart, however narrow", () => {
    for (const width of [320, 500, 1600]) {
      for (const n of [14, 60, 600, 2122]) {
        const { xTicks } = layoutChart([series(ramp(n), monthly(1850))], width, HEIGHT)!;
        expect(xTicks.length).toBeGreaterThanOrEqual(2);
        for (let i = 1; i < xTicks.length; i++) expect(xTicks[i]!.at - xTicks[i - 1]!.at).toBeGreaterThan(40);
      }
    }
  });

  it("counts harmonics after a Fourier", () => {
    const time = { kind: "calendar" as const, start: 0, step: 1 };
    const chart = layout(series(ramp(99), { kind: "frequency", start: 2, step: 1, total: 800, time }));
    expect(chart.kind).toBe("frequency");
    expect(labels(chart.xTicks)).toContain("20");
  });
});

describe("the value axis", () => {
  it("has a few round numbers, with a proper minus sign", () => {
    const { yTicks, plot } = layout(series([-0.83, 1.27]));
    expect(labels(yTicks)).toContain("0.0");
    expect(labels(yTicks).some((l) => /^−0\.\d$/.test(l))).toBe(true);
    expect(yTicks.length).toBeGreaterThanOrEqual(4);
    expect(yTicks.length).toBeLessThanOrEqual(12);
    for (const tick of yTicks) {
      expect(tick.at).toBeGreaterThanOrEqual(plot.top - 0.1);
      expect(tick.at).toBeLessThanOrEqual(plot.bottom + 0.1);
    }
  });

  it("covers every dataset", () => {
    const { curves, plot } = layout(series([0, 1]), series([100, -50]));
    for (const [, y] of curves.flatMap((c) => lines(c).flat())) {
      expect(y).toBeGreaterThanOrEqual(plot.top - 0.1);
      expect(y).toBeLessThanOrEqual(plot.bottom + 0.1);
    }
  });

  it("leaves room for long numbers", () => {
    const short = layout(series([0, 1])).plot.left;
    expect(layout(series([0, 1_200_000])).plot.left).toBeGreaterThan(short);
  });

  it("has a unit only if all the datasets share it", () => {
    expect(layout(series([1, 2]), series([1, 2])).unit).toBe("°C");
    expect(layout(series([1, 2]), series([1, 2], undefined, { valueUnit: "ppm" })).unit).toBeUndefined();
    expect(layout(series([1, 2]), series([1, 2], undefined, { valueUnit: undefined })).unit).toBeUndefined();
  });
});

describe("a value in the tooltip", () => {
  const text = (values: number[], value: number) => layout(series(values)).valueText(value);

  it("is as exact as the chart's scale deserves, for every dataset alike", () => {
    expect([-0.093567, 0.1645, 0.09166667].map((v) => text([-0.5, 0.5], v))).toEqual(["−0.0936", "0.1645", "0.0917"]);
    expect(text([313, 431], 429.18)).toBe("429.18");
    expect(text([1358, 1363], 1361.5714)).toBe("1361.571");
    expect(text([0, 400], 67)).toBe("67");
    expect(text([0, 2_000_000], 1_234_567.8)).toBe("1,234,568");
  });

  it("copes when they are all the same, or tiny", () => {
    expect(text([5, 5], 5)).toBe("5");
    expect(text([0, 3e-7], 1.23456e-7)).toBe("1.2346e−7");
  });
});

describe("the reading under the pointer", () => {
  const a = series([1, 2, NaN, 4], monthly(2000));
  const b = series([10, 20], { kind: "calendar", start: monthIndex(2000, 2), step: 1 });
  const chart = layout(a, b);
  const x = (i: number) => chart.plot.left + ((chart.plot.right - chart.plot.left) * (monthToMs(monthIndex(2000) + i) - monthToMs(monthIndex(2000)))) / (monthToMs(monthIndex(2000) + 3) - monthToMs(monthIndex(2000)));

  it("goes to the nearest sample, and gives every dataset's value there", () => {
    expect(readingAt([a, b], chart, x(1) + 5)).toEqual({ x: expect.closeTo(x(1), 1), label: "Feb 2000", values: [2, 10] });
  });

  it("has nothing for a dataset with a gap there, or that doesn't reach it", () => {
    expect(readingAt([a, b], chart, x(2))!.values).toEqual([undefined, 20]);
    expect(readingAt([a, b], chart, x(0))!.values).toEqual([1, undefined]);
    expect(readingAt([a, b], chart, x(3))!.values).toEqual([4, undefined]);
  });

  it("stops at the ends", () => {
    expect(readingAt([a, b], chart, -100)!.label).toBe("Jan 2000");
    expect(readingAt([a, b], chart, 5000)!.label).toBe("Apr 2000");
  });

  it("uses the yearly value for any month of that year", () => {
    const yearly = series([5, 6, 7], { kind: "calendar", start: monthIndex(2000), step: 12 });
    const both = [series(ramp(36), monthly(2000)), yearly];
    const wide = layout(...both);
    const july2001 = wide.plot.left + (wide.plot.right - wide.plot.left) * (18 / 35);
    expect(readingAt(both, wide, july2001)!.values).toEqual([18, 6]);
  });

  it("names the time as finely as the samples need", () => {
    const label = (axis: Axis) => readingAt([series([1, 2], axis)], layout(series([1, 2], axis)), 0)!.label;
    expect(label({ kind: "calendar", start: monthIndex(1998), step: 12 })).toBe("1998");
    expect(label({ kind: "fixed", start: Date.parse("1978-11-16"), step: 86_400_000 })).toBe("16 Nov 1978");
    expect(label({ kind: "fixed", start: Date.parse("1978-11-16T09:30Z"), step: 60_000 })).toBe("16 Nov 1978 09:30");
    expect(label({ kind: "fixed", start: Date.parse("1978-11-16T09:30:05Z"), step: 1000 })).toBe("16 Nov 1978 09:30:05");
    expect(label({ kind: "frequency", start: 12, step: 1, total: 99, time: { kind: "calendar", start: 0, step: 1 } })).toBe("Harmonic 12");
  });

  it("is quick over long datasets", () => {
    const long = Array.from({ length: 5 }, () => series(new Float64Array(1_000_000).fill(1), { kind: "fixed", start: 0, step: 1000 }));
    const wide = layout(...long);
    const start = performance.now();
    for (let i = 0; i < 1000; i++) readingAt(long, wide, i);
    expect(performance.now() - start).toBeLessThan(200);
  });
});
