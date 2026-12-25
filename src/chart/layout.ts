// Works out where everything on the chart goes. No React and no DOM.

import { scaleLinear, scaleUtc } from "d3-scale";
import type { Dataset } from "../engine";
import { indexBefore, indexFor, nearestIndex, placeAt, TINY, usualGap } from "./place";
import { DAY_MS, placeNamer, roundedText, thousands, tickTexts, valueText } from "./text";

/** Rough width of a character of the axis labels, erring on the wide side. */
const CHARACTER = 7.5;
/** Room for half of "28 Mar 2026" to the left of the plot, in px. */
const LEAST_LEFT = 42;

export interface Tick {
  /** px */
  at: number;
  label: string;
}

export interface ChartLayout {
  kind: "time" | "frequency";
  /** Edges of the plot area, in px. */
  plot: { left: number; top: number; right: number; bottom: number };
  xTicks: Tick[];
  yTicks: Tick[];
  /** Of the values, if the datasets all have the same one. */
  unit?: string;
  /** An SVG path for each dataset, "" if it has nothing to draw. */
  curves: string[];
  /** Where a value of zero is, in px, if it is inside the range. */
  zero?: number;
  /** What the edges of the plot stand for: places, as in place.ts, and values. */
  range: { from: number; to: number; low: number; high: number };
  /** Usual gap between the samples of each dataset. */
  gaps: number[];
  placeText(place: number): string;
  /** A value as exactly as the scale of the chart deserves. */
  valueText(value: number): string;
}

/** Undefined if there is nothing to draw, or no room for it. */
export function layoutChart(datasets: Dataset[], width: number, height: number): ChartLayout | undefined {
  const gaps = datasets.map((d) => usualGap(d.axis));
  const range = rangeOf(datasets, gaps);
  if (!range) return undefined;
  const kind = datasets[0]!.axis.kind === "frequency" ? "frequency" : "time";
  const first = datasets[0]!.valueUnit;
  const unit = datasets.every((d) => d.valueUnit === first) ? first : undefined;

  const top = unit ? 28 : 12;
  const bottom = height - (kind === "time" ? 28 : 46); // room to name the axis, if it is harmonics
  const values = valueTicks(range.low, range.high, bottom - top);
  const left = Math.max(LEAST_LEFT, Math.max(...values.map((v) => v.label.length)) * CHARACTER + 12);
  const plot = { left, top, right: width - 16, bottom };
  if (plot.right <= left || bottom <= top) return undefined;

  const placeText = placeNamer(datasets.map((d) => d.axis));
  // Enough for about a ten-thousandth of the range; toFixed() takes no more than 100
  const decimals = Math.min(100, Math.max(0, Math.round(4 - Math.log10(range.high - range.low))));
  const layout: ChartLayout = {
    kind, plot, unit, range, gaps, xTicks: [], yTicks: [], curves: [], placeText,
    valueText: (value) => roundedText(value, decimals),
  };
  layout.xTicks = placeTicks(layout, width);
  layout.yTicks = values.map(({ value, label }) => ({ at: yOf(layout, value), label }));
  layout.curves = datasets.map((d) => curve(d, layout));
  if (range.low < 0 && range.high > 0) layout.zero = yOf(layout, 0);
  return layout;
}

/** From the first sample with a value to the last, with a little room above and below. */
function rangeOf(datasets: Dataset[], gaps: number[]): ChartLayout["range"] | undefined {
  let [from, to, low, high] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const { axis, values } of datasets) {
    let first = -1;
    let last = -1;
    for (let i = 0; i < values.length; i++) {
      const value = values[i]!;
      if (!Number.isFinite(value)) continue;
      if (first < 0) first = i;
      last = i;
      if (value < low) low = value;
      if (value > high) high = value;
    }
    if (first < 0) continue;
    from = Math.min(from, placeAt(axis, first));
    to = Math.max(to, placeAt(axis, last));
  }
  if (from > to) return undefined;
  if (from === to) {
    const gap = Math.max(...gaps) || DAY_MS;
    from -= gap;
    to += gap;
  }
  // Values that differ only by rounding errors are all the same
  const same = high - low <= Math.abs(high) * 1e-9;
  const room = same ? Math.abs(high) * 0.1 || 1 : (high - low) * 0.05;
  return { from, to, low: low - room, high: high + room };
}

function xOf({ plot, range }: ChartLayout, place: number): number {
  return plot.left + ((place - range.from) / (range.to - range.from)) * (plot.right - plot.left);
}

function yOf({ plot, range }: ChartLayout, value: number): number {
  return plot.bottom - ((value - range.low) / (range.high - range.low)) * (plot.bottom - plot.top);
}

function valueTicks(low: number, high: number, height: number): { value: number; label: string }[] {
  const count = Math.max(2, Math.round(height / 50));
  const scale = scaleLinear().domain([low, high]);
  const values = scale.ticks(count);
  const labels = values.map(scale.tickFormat(count, "f"));
  const long = labels.some((label) => label.length > 10);
  return values.map((value, i) => ({ value, label: long ? valueText(value) : thousands(labels[i]!) }));
}

/** As many as fit without crowding. */
function placeTicks(layout: ChartLayout, width: number): Tick[] {
  const { kind, plot, range } = layout;
  const round = kind === "time" ? roundTimes : roundHarmonics;
  const half = (tick: Tick) => (tick.label.length * CHARACTER) / 2;
  for (let count = Math.max(3, Math.floor((plot.right - plot.left) / 100)); ; count--) {
    const places = round(range.from, range.to, count);
    const labels = kind === "time" ? tickTexts(places) : places.map(valueText);
    const ticks = places.map((place, i) => ({ at: xOf(layout, place), label: labels[i]! }));
    const apart = ticks.slice(1).every((tick, i) => tick.at - half(tick) - 12 > ticks[i]!.at + half(ticks[i]!));
    if (apart || count === 1) return ticks.filter((tick) => tick.at >= half(tick) && tick.at + half(tick) <= width);
  }
}

function roundTimes(from: number, to: number, count: number): number[] {
  return scaleUtc().domain([from, to]).ticks(count).map(Number);
}

function roundHarmonics(from: number, to: number, count: number): number[] {
  return scaleLinear().domain([from, to]).ticks(count).filter(Number.isInteger);
}

/** Draws only the first, lowest, highest and last sample in each column of pixels, which looks the same as them all.
 *  Gaps narrower than a pixel wouldn't show, so only wider ones break the curve. */
function curve({ axis, values }: Dataset, layout: ChartLayout): string {
  const lines: number[][] = []; // the samples drawn in each unbroken line
  let column: { x: number; first: number; low: number; high: number; last: number } | undefined;
  let lastX = -Infinity;
  const endColumn = () => {
    if (!column) return;
    const { first, low, high, last } = column;
    lines.at(-1)!.push(...new Set([first, Math.min(low, high), Math.max(low, high), last]));
  };

  let gap = true;
  for (let i = 0; i < values.length; i++) {
    const value = values[i]!;
    if (!Number.isFinite(value)) {
      gap = true;
      continue;
    }
    const x = xOf(layout, placeAt(axis, i));
    if (column?.x === Math.floor(x)) {
      if (value < values[column.low]!) column.low = i;
      if (value > values[column.high]!) column.high = i;
      column.last = i;
    } else {
      endColumn();
      if (gap && x - lastX > 1) lines.push([]);
      column = { x: Math.floor(x), first: i, low: i, high: i, last: i };
    }
    lastX = x;
    gap = false;
  }
  endColumn();

  const point = (i: number) => `${tenths(xOf(layout, placeAt(axis, i)))},${tenths(yOf(layout, values[i]!))}`;
  return lines.map((line) => {
    const points = line.map(point);
    // Round ends make a line of no length into a dot
    return `M${points.length > 1 ? points.join("L") : `${points[0]}L${points[0]}`}`;
  }).join("");
}

const tenths = (px: number) => Math.round(px * 10) / 10;

export interface Line {
  kind: "grid" | "axis";
  x1: number;
  x2: number;
  y1: number;
  y2: number;
}

export interface Label {
  text: string;
  x: number;
  /** Of the line that the letters stand on. */
  y: number;
  anchor: "start" | "middle" | "end";
}

/** Everything but the curves, for text of 12 px. */
export function frameOf({ kind, plot, xTicks, yTicks, unit, zero }: ChartLayout): { lines: Line[]; labels: Label[] } {
  const { left, top, right, bottom } = plot;
  const across = (kind: Line["kind"], y: number): Line => ({ kind, x1: left, x2: right, y1: y, y2: y });
  const upright = (kind: Line["kind"], x: number): Line => ({ kind, x1: x, x2: x, y1: top, y2: bottom });
  const lines = [...yTicks.map((tick) => across("grid", tick.at)), ...xTicks.map((tick) => upright("grid", tick.at))];
  if (zero !== undefined) lines.push(across("axis", zero));
  lines.push(upright("axis", left), across("axis", bottom));

  const labels: Label[] = [
    ...yTicks.map(({ at, label }): Label => ({ text: label, x: left - 8, y: at + 4.2, anchor: "end" })),
    ...xTicks.map(({ at, label }): Label => ({ text: label, x: at, y: bottom + 18, anchor: "middle" })),
  ];
  if (unit) labels.push({ text: unit, x: 6, y: 14, anchor: "start" });
  if (kind === "frequency") labels.push({ text: "Harmonic", x: (left + right) / 2, y: bottom + 37, anchor: "middle" });
  return { lines, labels };
}

/** What the chart says at one place along it. */
export interface Reading {
  /** px */
  x: number;
  label: string;
  /** Each dataset's value there, if it has one. */
  values: (number | undefined)[];
}

/** The reading at the sample nearest to `x`, whichever dataset that is in. */
export function readingAt(datasets: Dataset[], layout: ChartLayout, x: number): Reading | undefined {
  const place = nearestPlace(datasets, layout, x);
  if (place === undefined) return undefined;
  const values = datasets.map((d, k) => {
    const i = indexFor(d, place, layout.gaps[k]!);
    return i === undefined ? undefined : d.values[i];
  });
  return { x: xOf(layout, place), label: layout.placeText(place), values };
}

/** Where the samples of the reading at `x` are on their curves. That can be to one side of the reading, as a yearly
 *  sample is drawn at the start of its year but holds good until the end. */
export function dotsAt(datasets: Dataset[], layout: ChartLayout, x: number): ({ x: number; y: number } | undefined)[] {
  const place = nearestPlace(datasets, layout, x);
  return datasets.map((d, k) => {
    const i = place === undefined ? undefined : indexFor(d, place, layout.gaps[k]!);
    return i === undefined ? undefined : { x: xOf(layout, placeAt(d.axis, i)), y: yOf(layout, d.values[i]!) };
  });
}

/** Where the next sample of any dataset is, after the one nearest to `x`; or before it, if `direction` is -1. */
export function nextSample(datasets: Dataset[], layout: ChartLayout, x: number, direction: 1 | -1): number {
  const here = nearestPlace(datasets, layout, x);
  if (here === undefined) return x;
  const { from, to } = layout.range;
  let next = direction > 0 ? to : from;
  for (const { axis, values } of datasets) {
    const i = direction > 0 ? indexBefore(axis, here) + 1 : indexBefore(axis, here - 2 * TINY);
    if (!values.length) continue;
    const place = placeAt(axis, Math.min(values.length - 1, Math.max(0, i)));
    if ((place - here) * direction > TINY && (next - place) * direction > 0) next = place;
  }
  return xOf(layout, next);
}

function nearestPlace(datasets: Dataset[], { plot, range }: ChartLayout, x: number): number | undefined {
  const share = Math.min(1, Math.max(0, (x - plot.left) / (plot.right - plot.left)));
  const target = range.from + share * (range.to - range.from);
  let nearest: number | undefined;
  for (const d of datasets) {
    if (!d.values.length) continue;
    const place = placeAt(d.axis, nearestIndex(d, target));
    if (nearest === undefined || Math.abs(place - target) < Math.abs(nearest - target)) nearest = place;
  }
  return nearest;
}
