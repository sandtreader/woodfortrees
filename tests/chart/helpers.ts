import { expect } from "vitest";
import { monthIndex, type Axis, type Dataset } from "../../src/engine";

export function series(values: ArrayLike<number>, axis: Axis = { kind: "calendar", start: monthIndex(2000), step: 1 }, extra: Partial<Dataset> = {}): Dataset {
  return { sourceId: "x", name: "X", valueUnit: "°C", axis, values: Float64Array.from(values), history: [], ...extra };
}

/** The points of each unbroken line in a path that uses only M and L. */
export function lines(path: string): [number, number][][] {
  expect(path).toMatch(/^(M-?[\d.]+,-?[\d.]+(L-?[\d.]+,-?[\d.]+)*)*$/);
  return path.split("M").slice(1).map((line) => line.split("L").map((p) => p.split(",").map(Number) as [number, number]));
}
