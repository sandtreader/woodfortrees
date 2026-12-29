import { describe, expect, it } from "vitest";
import type { Axis, Dataset, TimeAxis } from "../../src/engine";
import { fourier, type Complex } from "../../src/engine/fft";
import { dataset, gap, list, monthly, run, runOne, uneven } from "./helpers";

/** Straight from the definition, to check the fast one against. */
function slow({ re, im }: Complex, direction: "forward" | "inverse"): Complex {
  const n = re.length;
  const out = { re: new Float64Array(n), im: new Float64Array(n) };
  for (let k = 0; k < n; k++) {
    for (let i = 0; i < n; i++) {
      const angle = ((direction === "forward" ? -2 : 2) * Math.PI * ((i * k) % n)) / n;
      out.re[k]! += re[i]! * Math.cos(angle) - im[i]! * Math.sin(angle);
      out.im[k]! += re[i]! * Math.sin(angle) + im[i]! * Math.cos(angle);
    }
    if (direction === "forward") {
      out.re[k]! /= n;
      out.im[k]! /= n;
    }
  }
  return out;
}

const wobble = (n: number, seed: number) => Float64Array.from({ length: n }, (_, i) => Math.sin(i * seed) + Math.cos(i * i * 0.1));
const furthest = (a: Float64Array, b: Float64Array) => a.reduce((most, v, i) => Math.max(most, Math.abs(v - b[i]!)), 0);

describe("fft", () => {
  it.each([1, 2, 3, 7, 8, 12, 41, 64, 487, 720])("matches the definition for %i samples", (n) => {
    const input = { re: wobble(n, 1.3), im: wobble(n, 0.7) };
    for (const direction of ["forward", "inverse"] as const) {
      const fast = fourier(input, direction);
      const right = slow(input, direction);
      expect(fast.re).toHaveLength(n);
      expect(furthest(fast.re, right.re)).toBeLessThan(1e-9);
      expect(furthest(fast.im, right.im)).toBeLessThan(1e-9);
    }
  });

  it("goes there and back on a long awkward length, without changing its input", () => {
    const n = 100_003; // prime
    const input = { re: wobble(n, 1.3), im: new Float64Array(n) };
    const copy = input.re.slice();
    const back = fourier(fourier(input, "forward"), "inverse");
    expect(furthest(back.re, copy)).toBeLessThan(1e-9);
    expect(furthest(back.im, input.im)).toBeLessThan(1e-9);
    expect(input.re).toEqual(copy);
  });
});

describe("fourier modules", () => {
  const n = 120;
  const wave = (cycles: number, size = 1) => Array.from({ length: n }, (_, i) => size * Math.cos((2 * Math.PI * cycles * i) / n));
  const add = (...waves: number[][]) => waves[0]!.map((_, i) => waves.reduce((sum, w) => sum + w[i]!, 0));
  const input = dataset(add(Array(n).fill(5), wave(2, 3), wave(20, 1)), monthly(1990), { valueUnit: "°C" });
  const spectrum = () => runOne("fourier", input);

  it("finds the waves", () => {
    const d = spectrum();
    expect(d.axis).toEqual({ kind: "frequency", start: 0, step: 1, total: n, time: monthly(1990) });
    const size = runOne("magnitude", d);
    expect(size.imag).toBeUndefined();
    expect([0, 1, 2, 19, 20, 100, 118].map((k) => Number(size.values[k]!.toFixed(9)))).toEqual([5, 0, 1.5, 0, 0.5, 0.5, 1.5]);
  });

  it("comes back as it was", () => {
    const back = runOne("inverse-fourier", spectrum());
    expect(back.axis).toEqual(monthly(1990));
    expect(back.imag).toBeUndefined();
    expect(back.valueUnit).toBe("°C");
    expect(list(back.values)).toEqual(list(input.values));
  });

  it("keeps harmonics up to a low-pass and from a high-pass", () => {
    const filtered = (type: string, harmonic: number) => list(runOne("inverse-fourier", runOne(type, spectrum(), { harmonic })).values, 6);
    expect(filtered("low-pass", 2)).toEqual(list(add(Array(n).fill(5), wave(2, 3)), 6));
    expect(filtered("low-pass", 1)).toEqual(list(Array(n).fill(5), 6));
    expect(filtered("low-pass", 0)).toEqual(list(Array(n).fill(5), 6));
    expect(filtered("high-pass", 1)).toEqual(list(add(wave(2, 3), wave(20, 1)), 6));
    expect(filtered("high-pass", 3)).toEqual(list(wave(20, 1), 6));
    expect(filtered("high-pass", 0)).toEqual(list(input.values, 6));
  });

  it("filters by harmonic, not position, after a cut", () => {
    const cut = runOne("to", runOne("from", spectrum(), { time: "1" }), { time: "30" });
    const size = runOne("magnitude", runOne("low-pass", cut, { harmonic: 10 }));
    expect(list(size.values)[1]).toBe(1.5); // harmonic 2
    expect(list(size.values)[19]).toBe(0); // harmonic 20
  });

  it("won't go back from only part of the harmonics", () => {
    const cut = runOne("from", spectrum(), { time: "1" });
    expect(run("inverse-fourier", [cut])).toMatchObject({ outputs: [], issues: [{ severity: "error" }] });
    const every = runOne("every", spectrum(), { samples: 2 });
    expect(run("inverse-fourier", [every])).toMatchObject({ outputs: [], issues: [{ severity: "error" }] });
  });

  it("bridges gaps with straight lines, and warns", () => {
    const { outputs, issues } = run("fourier", [dataset([gap, 1, gap, gap, 4, gap])]);
    expect(issues).toMatchObject([{ severity: "warning", dataset: "Test" }]);
    expect(list(runOne("inverse-fourier", outputs[0]!).values)).toEqual([1, 1, 2, 3, 4, 4]);
  });

  it("refuses uneven times, and data that is all gaps", () => {
    const prices = dataset([1, 2], uneven("2026-12-24", "2026-12-28"));
    expect(run("fourier", [prices])).toMatchObject({ outputs: [], issues: [{ severity: "error" }] });
    expect(run("fourier", [dataset([gap, gap])])).toMatchObject({ outputs: [], issues: [{ severity: "error" }] });
  });

  it("goes back to days too", () => {
    const axis: TimeAxis = { kind: "fixed", start: Date.parse("2024-01-01"), step: 86_400_000 };
    expect(runOne("inverse-fourier", runOne("fourier", dataset([1, 2, 4], axis))).axis).toEqual(axis);
  });

  it("fades both ends with a window, leaving the middle and any gaps", () => {
    const d = runOne("window", dataset([2, 2, gap, 2, 2]));
    expect(list(d.values)).toEqual([0, 1, null, 1, 0]);
    expect(list(runOne("window", dataset([3, 3, 3])).values)).toEqual([0, 3, 0]);
  });
});
