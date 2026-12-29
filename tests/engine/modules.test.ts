import { describe, expect, it } from "vitest";
import type { Axis, Dataset } from "../../src/engine";
import { daily, dataset, gap, list, monthly, run, runOne, uneven } from "./helpers";

const upTo = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

describe("dataset", () => {
  const wti2 = dataset([1, 2], monthly(1979), { sourceId: "wti2", name: "WTI2" });
  const context = { dataset: (id: string) => (id === "wti2" ? wti2 : id === "slow" ? "loading" as const : "unknown" as const) };

  it("gives the dataset asked for", () => {
    expect(run("dataset", [], { id: "wti2" }, context)).toEqual({ outputs: [wti2], issues: [] });
  });

  it("says when it is still loading, and when there is no such thing", () => {
    expect(run("dataset", [], { id: "slow" }, context)).toMatchObject({ outputs: [], issues: [{ severity: "pending" }] });
    expect(run("dataset", [], { id: "hadcrut9" }, context)).toMatchObject({
      outputs: [],
      issues: [{ severity: "error", message: expect.stringContaining("hadcrut9") }],
    });
  });

  it("says when its data can't be had for now", () => {
    const { outputs, issues } = run("dataset", [], { id: "wti2" }, { dataset: () => "unavailable" });
    expect(outputs).toEqual([]);
    expect(issues).toEqual([{ severity: "error", message: expect.stringMatching(/wti2.*later/) }]);
  });
});

describe("test-signal", () => {
  const signal = (shape: string, cycles = 1) => run("test-signal", [], { shape, cycles }).outputs[0]!;

  it("is 1200 months from 1900, between −0.5 and 0.5", () => {
    for (const shape of ["sine", "square", "sawtooth", "triangle", "noise"]) {
      const d = signal(shape, 10);
      expect(d.axis).toEqual(monthly(1900));
      expect(d.values).toHaveLength(1200);
      expect(Math.min(...d.values)).toBeGreaterThanOrEqual(-0.5);
      expect(Math.max(...d.values)).toBeLessThanOrEqual(0.5);
      expect(d.name.toLowerCase()).toContain(shape);
    }
  });

  it("makes the same noise each time, spread evenly", () => {
    const noise = signal("noise").values;
    expect([...noise]).toEqual([...signal("noise").values]);
    const mean = noise.reduce((a, b) => a + b) / 1200;
    expect(Math.abs(mean)).toBeLessThan(0.05);
    expect(new Set(noise).size).toBeGreaterThan(1190);
  });
});

describe("from and to", () => {
  const from = (d: Dataset, time?: string) => runOne("from", d, time === undefined ? {} : { time });
  const to = (d: Dataset, time?: string) => runOne("to", d, time === undefined ? {} : { time });

  it("keep from the start up to but not including the end", () => {
    const input = dataset(upTo(36), monthly(2000));
    expect(from(input, "2001").axis).toEqual(monthly(2001));
    expect(list(from(input, "2001").values)).toEqual(upTo(24).map((i) => i + 12));
    expect(to(input, "2002").axis).toEqual(monthly(2000));
    expect(list(to(input, "2002").values)).toEqual(upTo(24));
    for (const d of [to(from(input, "2001"), "2002"), from(to(input, "2002"), "2001")]) {
      expect(d.axis).toEqual(monthly(2001));
      expect(list(d.values)).toEqual(upTo(12).map((i) => i + 12));
    }
  });

  it("keep everything if they are blank", () => {
    const input = dataset(upTo(24), monthly(2000));
    for (const d of [from(input), from(input, ""), to(input), to(input, " ")]) expect(d.values).toHaveLength(24);
  });

  it("work on days and uneven times", () => {
    expect(list(to(from(dataset(upTo(60), daily("2024-01-01")), "2024-02-28"), "2024-03").values)).toEqual([59, 60]);
    const prices = dataset([10, 11, 12], uneven("2026-12-24", "2026-12-28", "2026-12-29"));
    expect(from(prices, "2026-12-25").axis).toEqual(uneven("2026-12-28", "2026-12-29"));
  });

  it("cut complex harmonics", () => {
    const axis: Axis = { kind: "frequency", start: 0, step: 1, total: 4, time: monthly(2000) as never };
    const d = to(from(dataset([1, 2, 3, 4], axis, { imag: Float64Array.from([5, 6, 7, 8]) }), "1"), "3");
    expect(d.axis).toEqual({ ...axis, start: 1 });
    expect([list(d.values), list(d.imag)]).toEqual([[2, 3], [6, 7]]);
  });

  it.each(["from", "to"])("say so when %s can't read a time, or nothing is left", (type) => {
    expect(run(type, [dataset([1])], { time: "soon" })).toMatchObject({ outputs: [], issues: [{ severity: "error", message: expect.stringContaining("soon") }] });
    const past = type === "from" ? "2050" : "1950";
    expect(run(type, [dataset([1])], { time: past })).toMatchObject({ outputs: [], issues: [{ severity: "warning" }] });
  });
});

describe("last and every", () => {
  it("keeps the last samples, or all if there are fewer", () => {
    const d = runOne("last", dataset(upTo(12)), { samples: 3 });
    expect(d.axis).toEqual(monthly(2000, 10));
    expect(list(d.values)).toEqual([10, 11, 12]);
    expect(runOne("last", dataset([1, 2]), { samples: 5 }).values).toHaveLength(2);
  });

  it("keeps one sample in every so many", () => {
    const d = runOne("every", dataset(upTo(25)), { samples: 12 });
    expect(d.axis).toEqual({ kind: "calendar", start: 24000, step: 12 });
    expect(list(d.values)).toEqual([1, 13, 25]);
  });
});

describe("transforms", () => {
  const input = dataset([1, gap, 3, -5], undefined, { valueUnit: "°C" });
  const values = (type: string, params = {}) => list(runOne(type, input, params).values);

  it("leaves gaps where they are", () => {
    expect(values("scale", { factor: -2 })).toEqual([-2, null, -6, 10]);
    expect(values("offset", { amount: 0.5 })).toEqual([1.5, null, 3.5, -4.5]);
    expect(values("normalise")).toEqual([0.25, null, 0.5, -0.5]);
    expect(values("detrend", { amount: 3 })).toEqual([1, null, 1, -8]);
    expect(values("integral")).toEqual([1, null, 4, -1]);
  });

  it("differences only neighbouring samples, and starts one later", () => {
    const d = runOne("derivative", dataset([1, 4, gap, 2, 3]));
    expect(d.axis).toEqual(monthly(2000, 2));
    expect(list(d.values)).toEqual([3, null, null, 1]);
  });

  it("has no log of zero or less", () => {
    expect(list(runOne("log", dataset([100, 0, -1, 0.1])).values)).toEqual([2, null, null, -1]);
  });

  it("scales both parts of complex data", () => {
    const axis: Axis = { kind: "frequency", start: 0, step: 1, total: 2, time: monthly(2000) as never };
    const d = runOne("scale", dataset([1, 2], axis, { imag: Float64Array.from([3, 4]) }), { factor: 2 });
    expect([list(d.values), list(d.imag)]).toEqual([[2, 4], [6, 8]]);
  });

  it("leaves a flat line alone when normalising", () => {
    expect(list(runOne("normalise", dataset([2, 2, 2])).values)).toEqual([2, 2, 2]);
  });

  it("drops the unit only when the values no longer have it", () => {
    for (const type of ["normalise", "log"]) expect(runOne(type, input).valueUnit).toBeUndefined();
    for (const type of ["scale", "offset", "detrend"]) expect(runOne(type, input).valueUnit).toBe("°C");
    expect(runOne("mean", input, { samples: 1 }).valueUnit).toBe("°C");
  });
});

describe("baseline", () => {
  it("shifts each dataset by its own mean over the period, ignoring gaps", () => {
    const a = dataset([1, 2, gap, 4, 100], { kind: "calendar", start: 24000, step: 12 }, { name: "A" });
    const b = dataset([10, 10, 10, 10, 11], a.axis, { name: "B" });
    const { outputs, issues } = run("baseline", [a, b], { from: "2000", to: "2003" });
    expect(issues).toEqual([]);
    expect(outputs.map((d) => list(d.values))).toEqual([[-0.5, 0.5, null, 2.5, 98.5], [0, 0, 0, 0, 1]]);
    expect(outputs.map((d) => d.history[0]!.info)).toEqual([{ mean: 1.5 }, { mean: 10 }]);
  });

  it("uses everything when no period is given", () => {
    expect(list(runOne("baseline", dataset([1, 2, 3])).values)).toEqual([-1, 0, 1]);
  });

  it("leaves out a dataset with nothing in the period, and says so", () => {
    const { outputs, issues } = run("baseline", [dataset(upTo(12), monthly(1980), { name: "Old" }), dataset(upTo(12))], { from: "2000", to: "2001" });
    expect(outputs.map((d) => d.name)).toEqual(["Test"]);
    expect(issues).toMatchObject([{ severity: "error", dataset: "Old" }]);
  });
});

describe("mean", () => {
  it("centres an odd number of samples", () => {
    const d = runOne("mean", dataset([1, 2, 6, 3, 9]), { samples: 3 });
    expect(d.axis).toEqual(monthly(2000, 2));
    expect(list(d.values)).toEqual([3, 11 / 3, 6].map((v) => Number(v.toFixed(9))));
  });

  it("with an even number, averages as many before as from the sample on, and keeps the last", () => {
    const d = runOne("mean", dataset([1, 2, 3, 4, 5, 6]), { samples: 4 });
    expect(d.axis).toEqual(monthly(2000, 3));
    expect(list(d.values)).toEqual([2.5, 3.5, 4.5]);
  });

  it("counts samples, whatever they are", () => {
    const yearly: Axis = { kind: "calendar", start: 24000, step: 12 };
    expect(runOne("mean", dataset(upTo(5), yearly), { samples: 3 }).axis).toEqual({ ...yearly, start: 24012 });
    const prices = dataset([1, 2, 3, 4], uneven("2026-12-24", "2026-12-28", "2026-12-29", "2026-12-30"));
    expect(runOne("mean", prices, { samples: 3 }).axis).toEqual(uneven("2026-12-28", "2026-12-29"));
  });

  it("needs at least half the samples", () => {
    expect(list(runOne("mean", dataset([1, gap, 3, gap, gap, gap, 5]), { samples: 4 }).values)).toEqual([2, null, null, null]);
    expect(list(runOne("mean", dataset([1, gap, gap, 4]), { samples: 3 }).values)).toEqual([null, null]);
  });

  it("stays accurate over a long run of large values", () => {
    const values = Array.from({ length: 5000 }, (_, i) => 1e6 + Math.sin(i));
    const got = runOne("mean", dataset(values), { samples: 100 }).values;
    for (const i of [0, 2500, got.length - 1]) {
      const direct = values.slice(i, i + 100).reduce((a, b) => a + b) / 100;
      expect(Math.abs(got[i]! - direct)).toBeLessThan(1e-6);
    }
  });

  it("has nothing to give with too few samples", () => {
    expect(run("mean", [dataset([1, 2])], { samples: 3 })).toMatchObject({ outputs: [], issues: [{ severity: "warning" }] });
  });
});

describe("isolate and compress", () => {
  it("isolates what the mean leaves", () => {
    const input = dataset([1, 2, 6, 3, gap, 9, 9]);
    const mean = runOne("mean", input, { samples: 3 });
    const left = runOne("isolate", input, { samples: 3 });
    expect(left.axis).toEqual(mean.axis);
    expect(list(left.values)).toEqual(list(mean.values.map((m, i) => input.values[i + 1]! - m)));
    expect(list(left.values)[3]).toBeNull();
  });

  it("averages whole groups", () => {
    const d = runOne("compress", dataset(upTo(26)), { samples: 12 });
    expect(d.axis).toEqual({ kind: "calendar", start: 24000, step: 12 });
    expect(list(d.values)).toEqual([6.5, 18.5]);
  });

  it("needs half a group, and works on uneven times", () => {
    expect(list(runOne("compress", dataset([1, gap, gap, gap]), { samples: 2 }).values)).toEqual([1, null]);
    const prices = dataset([1, 3, 5, 7, 9], uneven("2026-12-24", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31"));
    const d = runOne("compress", prices, { samples: 2 });
    expect(d.axis).toEqual(uneven("2026-12-24", "2026-12-29"));
    expect(list(d.values)).toEqual([2, 6]);
  });
});

describe("average", () => {
  const a = dataset([1, 2, 3, 4], monthly(2000, 1), { name: "A", valueUnit: "°C" });
  const b = dataset([10, gap, 30, 40], monthly(2000, 2), { name: "B", valueUnit: "°C" });

  it("averages the samples they share, with a gap wherever any has one", () => {
    const { outputs, issues } = run("average", [a, b]);
    expect(issues).toEqual([]);
    expect(outputs).toHaveLength(1);
    expect(outputs[0]).toMatchObject({ name: "Average of A, B", valueUnit: "°C", axis: monthly(2000, 2) });
    expect(list(outputs[0]!.values)).toEqual([6, null, 17]);
    expect(outputs[0]!.history).toHaveLength(1);
  });

  it("gives one dataset back as it was", () => {
    expect(list(run("average", [a]).outputs[0]!.values)).toEqual([1, 2, 3, 4]);
  });

  it("refuses different steps, and says when nothing overlaps", () => {
    const yearly = dataset([1, 2], { kind: "calendar", start: 24000, step: 12 });
    expect(run("average", [a, yearly])).toMatchObject({ outputs: [], issues: [{ severity: "error" }] });
    expect(run("average", [a, dataset([1], monthly(2010))])).toMatchObject({ outputs: [], issues: [{ severity: "error" }] });
  });

  it("warns about mixed units, and leaves the unit off", () => {
    const { outputs, issues } = run("average", [a, dataset([1, 2, 3, 4], a.axis, { valueUnit: "ppm" })]);
    expect(outputs[0]!.valueUnit).toBeUndefined();
    expect(issues).toMatchObject([{ severity: "warning" }]);
  });
});

describe("trend", () => {
  const info = (d: Dataset) => d.history.at(-1)!.info as { slope: number; per: string };

  it("fits a line to every sample, ignoring gaps", () => {
    const d = runOne("trend", dataset([1, gap, 3, 4, gap]));
    expect(d.axis).toEqual(monthly(2000));
    expect(list(d.values)).toEqual([1, 2, 3, 4, 5]);
  });

  it("gives the same slope after compressing", () => {
    const line = dataset(Array.from({ length: 480 }, (_, i) => i / 120), monthly(1980));
    const direct = info(runOne("trend", line));
    expect(direct).toEqual({ slope: expect.closeTo(1, 9), per: "decade" });
    expect(info(runOne("trend", runOne("compress", line, { samples: 12 })))).toEqual({ slope: expect.closeTo(1, 9), per: "decade" });
  });

  it.each([
    ["decade", 86_400_000 * 365, 11],
    ["year", 86_400_000, 800],
    ["day", 3_600_000, 200],
    ["hour", 60_000, 300],
    ["minute", 1000, 600],
    ["second", 10, 1000],
    ["second", 1, 1500],
  ])("gives the slope per %s when that suits the span", (per, step, count) => {
    const d = dataset(Array.from({ length: count }, (_, i) => i * step), { kind: "fixed", start: Date.parse("2026-12-25"), step });
    const size = { decade: 3652.425 * 86_400_000, year: 365.2425 * 86_400_000, day: 86_400_000, hour: 3_600_000, minute: 60_000, second: 1000 }[per]!;
    const found = info(runOne("trend", d));
    expect(found.per).toBe(per);
    expect(found.slope / size).toBeCloseTo(1, 10);
  });

  it("uses real time between uneven samples", () => {
    const d = runOne("trend", dataset([0, 4, 5], uneven("2026-12-24", "2026-12-28", "2026-12-29")));
    expect(list(d.values, 6)).toEqual([0, 4, 5]);
    expect(info(d)).toEqual({ slope: expect.closeTo(1, 6), per: "day" });
  });

  it("needs two samples", () => {
    expect(run("trend", [dataset([1, gap])])).toMatchObject({ outputs: [], issues: [{ severity: "error" }] });
  });
});

describe("graph", () => {
  const spectrum = dataset([1, 2], { kind: "frequency", start: 0, step: 1, total: 2, time: monthly(2000) as never }, { name: "Spectrum" });

  it("passes on everything, in order", () => {
    const inputs = [dataset([1]), dataset([2], daily("2024-01-01"))];
    expect(run("graph", inputs)).toEqual({ outputs: inputs, issues: [] });
  });

  it("won't mix time and harmonics", () => {
    const { outputs, issues } = run("graph", [dataset([1]), spectrum]);
    expect(outputs.map((d) => d.name)).toEqual(["Test"]);
    expect(issues).toMatchObject([{ severity: "error", dataset: "Spectrum" }]);
  });

  it("warns that only the real part is drawn", () => {
    const { outputs, issues } = run("graph", [{ ...spectrum, imag: Float64Array.from([0, 1]) }]);
    expect(outputs).toHaveLength(1);
    expect(issues).toMatchObject([{ severity: "warning", message: expect.stringMatching(/Magnitude/) }]);
  });
});
