// Finding samples by their place along the chart: a time in ms since 1970 or, after a Fourier, a harmonic.

import { monthIndex, timeAt, type Axis, type Dataset } from "../engine";

/** Too close to tell apart: a rounding error, if steps aren't a whole number of ms. */
export const TINY = 1e-3;

export function placeAt(axis: Axis, i: number): number {
  return axis.kind === "frequency" ? axis.start + i * axis.step : timeAt(axis, i);
}

/** Index of the last sample at or before a place. Can be before the first or after the last. */
export function indexBefore(axis: Axis, place: number): number {
  const target = place + TINY;
  if (axis.kind === "explicit") return countUpTo(axis.times, target) - 1;
  if (axis.kind !== "calendar") return Math.floor((target - axis.start) / axis.step);
  const date = new Date(Math.floor(target)); // which rounds towards 1970 if left to itself
  return Math.floor((monthIndex(date.getUTCFullYear(), date.getUTCMonth() + 1) - axis.start) / axis.step);
}

function countUpTo(times: Float64Array, target: number): number {
  let low = 0;
  let high = times.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (times[middle]! <= target) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** Index of the nearest sample to a place. There must be at least one. */
export function nearestIndex({ axis, values }: Dataset, place: number): number {
  const last = values.length - 1;
  const before = Math.min(last, Math.max(0, indexBefore(axis, place)));
  const after = Math.min(last, before + 1);
  return placeAt(axis, after) - place < place - placeAt(axis, before) ? after : before;
}

/** Index of the sample that holds good at a place, if there is one with a value. `gap` is the usualGap(). */
export function indexFor(dataset: Dataset, place: number, gap: number): number | undefined {
  const { axis, values } = dataset;
  if (!values.length) return undefined;
  // Even samples last until the next, but uneven ones have no set length, and harmonics are single points
  const even = axis.kind === "calendar" || axis.kind === "fixed";
  const i = even ? indexBefore(axis, place) : nearestIndex(dataset, place);
  const reach = even ? Infinity : axis.kind === "explicit" ? Math.max(TINY, gap / 2) : TINY;
  return Number.isFinite(values[i]) && Math.abs(placeAt(axis, i) - place) < reach ? i : undefined;
}

/** The usual gap between samples, or 0 if there is only one uneven one. */
export function usualGap(axis: Axis): number {
  if (axis.kind !== "explicit") return placeAt(axis, 1) - placeAt(axis, 0);
  const gaps = axis.times.slice(1).map((time, i) => time - axis.times[i]!).sort();
  return gaps[gaps.length >> 1] ?? 0;
}
