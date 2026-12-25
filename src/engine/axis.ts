import type { Axis, Dataset, ExplicitAxis, FrequencyAxis, TimeAxis } from "./types";

/** Mean length of a year, in ms. */
export const YEAR_MS = 365.2425 * 86_400_000;

/** ms small enough to be a rounding error, if steps aren't a whole number of ms. */
const TINY_MS = 1e-3;
/** The same for months, from decimal years. */
const TINY_MONTH = 1e-6;

/** Months since January of year 0. `month` counts from 1. */
export function monthIndex(year: number, month = 1): number {
  return year * 12 + month - 1;
}

/** Start of a month, in ms since 1970. Works for years before 100 too. */
export function monthToMs(month: number): number {
  // Date.UTC() would take years 0 to 99 as 1900 to 1999
  return new Date(0).setUTCFullYear(Math.floor(month / 12), month - Math.floor(month / 12) * 12, 1);
}

/** Time of sample `i`, in ms since 1970. */
export function timeAt(axis: TimeAxis, i: number): number {
  if (axis.kind === "explicit") return axis.times[i] ?? NaN;
  const at = axis.start + i * axis.step;
  return axis.kind === "calendar" ? monthToMs(at) : at;
}

/** Where sample `i` falls, for fitting lines: in years, or in harmonics. */
export function positionAt(axis: Axis, i: number): number {
  if (axis.kind === "frequency") return axis.start + i * axis.step;
  if (axis.kind === "calendar") return (axis.start + i * axis.step) / 12;
  return 1970 + timeAt(axis, i) / YEAR_MS;
}

/** How far sample `i` is from the first, in the axis's own units: months, ms or harmonics. Exact, where taking one
 *  positionAt() from another loses anything much under a second. */
export function distanceAt(axis: Axis, i: number): number {
  return axis.kind === "explicit" ? timeAt(axis, i) - timeAt(axis, 0) : i * axis.step;
}

/** The axis of samples `from` up to but not including `to`. */
export function sliceAxis(axis: Axis, from: number, to?: number): Axis {
  if (axis.kind === "explicit") return { ...axis, times: axis.times.slice(from, to) };
  return { ...axis, start: axis.start + from * axis.step };
}

/** The axis of every `n`th sample, starting with the first. */
export function strideAxis(axis: Axis, n: number): Axis {
  if (axis.kind === "explicit") return { ...axis, times: axis.times.filter((_, i) => i % n === 0) };
  return { ...axis, step: axis.step * n };
}

/** Index of the first of `count` samples at or after a time typed by the user, or `count` if there is none.
 *  Undefined if the text can't be read. Takes a year ("1979"), a decimal year ("1944.42"), or a UTC date with an
 *  optional time ("1979-06", "1979-06-15", "1979-06-15T09:30:05.250Z"). On a frequency axis, takes a harmonic. */
export function indexAt(axis: Axis, count: number, text: string): number | undefined {
  const target = targetOn(axis, text.trim());
  if (target === undefined || Number.isNaN(target)) return undefined;
  if (axis.kind === "explicit") return firstAtOrAfter(axis.times.subarray(0, count), target);
  const tolerance = axis.kind === "fixed" ? TINY_MS : 0;
  const index = Math.ceil((target - axis.start - tolerance) / axis.step);
  return Math.min(count, Math.max(0, index));
}

/** Text as the axis counts: a harmonic, whole months rounded up, or ms. */
function targetOn(axis: Axis, text: string): number | undefined {
  const number = /^-?\d+(\.\d*)?$/.test(text) ? Number(text) : undefined;
  if (axis.kind === "frequency") return number;
  const date = number === undefined ? readDate(text) : undefined;
  if (axis.kind === "calendar") {
    if (number !== undefined) return Math.ceil(number * 12 - TINY_MONTH);
    return date && monthAtOrAfter(date);
  }
  return number === undefined ? date?.getTime() : yearToMs(number);
}

function readDate(text: string): Date | undefined {
  if (!/^\d{4}-\d\d(-\d\d(T\d\d:\d\d(:\d\d(\.\d+)?)?Z?)?)?$/.test(text)) return undefined;
  const date = new Date(text.includes("T") && !text.endsWith("Z") ? `${text}Z` : text);
  // Some browsers read 30 February as 1 or 2 March
  const real = !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text.slice(0, 10));
  return real ? date : undefined;
}

function monthAtOrAfter(date: Date): number {
  const month = monthIndex(date.getUTCFullYear(), date.getUTCMonth() + 1);
  return monthToMs(month) < date.getTime() ? month + 1 : month;
}

/** The decimals are a fraction of that particular year, leap or not. */
function yearToMs(year: number): number {
  const whole = Math.floor(year);
  const start = monthToMs(monthIndex(whole));
  return Math.round(start + (year - whole) * (monthToMs(monthIndex(whole + 1)) - start));
}

function firstAtOrAfter(times: Float64Array, ms: number): number {
  let low = 0;
  let high = times.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (times[middle]! < ms) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** The samples a set of datasets have in common: for each of them, the index of every shared sample.
 *  Undefined if they don't step alike; empty lists if they do but never overlap. */
export function shareAxis(datasets: Dataset[]): { axis: Axis; indices: Int32Array[] } | undefined {
  const first = datasets[0]?.axis;
  if (!first) return undefined;
  if (first.kind === "explicit") return shareTimes(datasets);

  // How many steps each starts after the first one does
  const leads: number[] = [];
  for (const { axis } of datasets) {
    const lead = stepsBetween(first, axis);
    if (lead === undefined) return undefined;
    leads.push(lead);
  }
  const from = Math.max(...leads);
  const to = Math.min(...datasets.map((d, k) => leads[k]! + d.values.length));
  const length = Math.max(0, to - from);
  return {
    axis: sliceAxis(first, from),
    indices: leads.map((lead) => Int32Array.from({ length }, (_, i) => from - lead + i)),
  };
}

/** Steps from the start of one axis to the start of another, or undefined if their samples don't line up. */
function stepsBetween(a: Exclude<Axis, ExplicitAxis>, b: Axis): number | undefined {
  if (b.kind === "explicit" || a.kind !== b.kind || a.step !== b.step) return undefined;
  if (a.kind === "frequency" && b.kind === "frequency" && !sameHarmonics(a, b)) return undefined;
  const steps = Math.round((b.start - a.start) / a.step);
  return Math.abs(a.start + steps * a.step - b.start) < TINY_MS ? steps : undefined;
}

/** Harmonic 5 is only the same wavelength in both if they came from the same length of time. */
function sameHarmonics(a: FrequencyAxis, b: FrequencyAxis): boolean {
  if (a.total !== b.total || a.time.kind === "explicit" || b.time.kind === "explicit") return false;
  return a.time.kind === b.time.kind && a.time.step === b.time.step;
}

function shareTimes(datasets: Dataset[]): { axis: Axis; indices: Int32Array[] } | undefined {
  const times: Float64Array[] = [];
  for (const { axis } of datasets) {
    if (axis.kind !== "explicit") return undefined;
    times.push(axis.times);
  }
  const next = times.map(() => 0);
  const found: number[][] = times.map(() => []);
  for (const time of times[0]!) {
    times.forEach((t, k) => {
      while (t[next[k]!]! < time) next[k]!++;
    });
    if (times.every((t, k) => t[next[k]!] === time)) next.forEach((i, k) => found[k]!.push(i));
  }
  const indices = found.map((list) => Int32Array.from(list));
  return { axis: { kind: "explicit", times: Float64Array.from(indices[0]!, (i) => times[0]![i]!) }, indices };
}
