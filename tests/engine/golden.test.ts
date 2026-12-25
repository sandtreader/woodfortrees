// Results from the old `analyse` program (see tests/golden/generate.py), for the steps it gets right.
import { describe, expect, it } from "vitest";
import type { Dataset, Params } from "../../src/engine";
import { monthIndex } from "../../src/engine";
import golden from "../golden/analyse.json";
import { dataset, monthly, run, runOne } from "./helpers";

interface Old { start: number; values: number[]; imag?: number[] }
const steps = golden.steps as Record<string, Old>;
const input = dataset(golden.input.values, monthly(1979));

/** Our module for each old step, and what its number means. */
const translate: Record<string, [string, string?]> = {
  from: ["range", "from"], to: ["range", "to"], last: ["last", "samples"], every: ["every", "samples"],
  scale: ["scale", "factor"], offset: ["offset", "amount"], normalise: ["normalise"], detrend: ["detrend", "amount"],
  derivative: ["derivative"], integral: ["integral"], log: ["log"], mean: ["mean", "samples"], isolate: ["isolate", "samples"],
  compress: ["compress", "samples"], trend: ["trend"], window: ["window"], fourier: ["fourier"], magnitude: ["magnitude"],
  "inverse-fourier": ["inverse-fourier"], "low-pass": ["low-pass", "harmonic"], "high-pass": ["high-pass", "harmonic"],
};

function ours(command: string): Dataset {
  const words = command.split(" ");
  let d = input;
  while (words.length) {
    const [type, param] = translate[words.shift()!]!;
    const value = param && words.shift()!;
    const params: Params = param ? { [param]: type === "range" ? value! : Number(value) } : {};
    d = runOne(type, d, params);
  }
  return d;
}

function expectSame(got: ArrayLike<number>, old: number[]) {
  expect(got).toHaveLength(old.length);
  const worst = old.reduce((most, v, i) => Math.max(most, Math.abs(got[i]! - v) / Math.max(1, Math.abs(v))), 0);
  expect(worst).toBeLessThan(1e-9);
}

const startOf = (d: Dataset) => (d.axis.kind === "calendar" ? d.axis.start / 12 : d.axis.kind === "frequency" ? d.axis.start : NaN);

describe("the same as the old program", () => {
  const different = /log|trend|(mean|isolate) 12$/;
  for (const [command, old] of Object.entries(steps).filter(([c]) => !different.test(c))) {
    it(command, () => {
      const d = ours(command);
      expect(startOf(d)).toBeCloseTo(old.start, 6);
      expectSame(d.values, old.values);
      if (old.imag) expectSame(d.imag!, old.imag);
    });
  }

  for (const [command, old] of Object.entries(golden.signals as Record<string, Old>)) {
    it(command, () => {
      const [shape, cycles] = command.split(" ");
      expectSame(run("test-signal", [], { shape: shape!, cycles: Number(cycles) }).outputs[0]!.values, old.values);
    });
  }
});

describe("different on purpose", () => {
  it.each(["mean 12", "isolate 12"])("%s keeps the last sample", (command) => {
    const d = ours(command);
    const old = steps[command]!;
    expect(startOf(d)).toBeCloseTo(old.start, 6);
    expect(d.values).toHaveLength(old.values.length + 1);
    expectSame(d.values.slice(0, -1), old.values);
  });

  it("log gives gaps, not 0, for zero and below", () => {
    const got = ours("log").values;
    steps.log!.values.forEach((old, i) => {
      if (input.values[i]! > 0) expect(got[i]).toBeCloseTo(old, 9);
      else expect(got[i]).toBeNaN();
    });
  });

  it.each(["trend", "mean 13 trend"])("%s draws the same line, with a point for every sample", (command) => {
    const d = ours(command);
    const [first, beyond] = steps[command]!.values; // the old line ran one sample past the end
    const n = d.values.length;
    expect(n).toBe(command === "trend" ? input.values.length : input.values.length - 12);
    expect(d.values[0]).toBeCloseTo(first!, 9);
    expect(d.values[n - 1]! + (beyond! - first!) / n).toBeCloseTo(beyond!, 9);
    expect(d.history.at(-1)!.info).toEqual({ slope: expect.closeTo(((beyond! - first!) / n) * 120, 9), per: "decade" });
  });

  it("starts where the old one did", () => expect((input.axis as { start: number }).start).toBe(monthIndex(golden.input.start)));
});
