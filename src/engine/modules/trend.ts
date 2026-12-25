import { distanceAt, YEAR_MS } from "../axis";
import type { Dataset, ModuleDefinition } from "../types";
import { perDataset, through, trendLabel } from "./helpers";

/** Least squares. Works in distances from the first sample, centred on their mean, as ms since 1970 are so big that
 *  their squares would swamp a short span. */
function fit({ axis, values }: Dataset): { slope: number; at(i: number): number } | undefined {
  const present: number[] = [];
  values.forEach((v, i) => {
    if (!Number.isNaN(v)) present.push(i);
  });
  const meanX = present.reduce((sum, i) => sum + distanceAt(axis, i), 0) / present.length;
  const meanY = present.reduce((sum, i) => sum + values[i]!, 0) / present.length;
  let xx = 0;
  let xy = 0;
  for (const i of present) {
    const x = distanceAt(axis, i) - meanX;
    xx += x * x;
    xy += x * (values[i]! - meanY);
  }
  if (!(xx > 0)) return undefined; // fewer than two different times
  const slope = xy / xx;
  return { slope, at: (i) => meanY + slope * (distanceAt(axis, i) - meanX) };
}

const units: [string, number][] = [
  ["decade", 10 * YEAR_MS],
  ["year", YEAR_MS],
  ["day", 86_400_000],
  ["hour", 3_600_000],
  ["minute", 60_000],
  ["second", 1000],
];

/** What to give the slope per: the longest of these that fits in the data, and its size in the axis's own units. */
function slopeUnit({ axis, values }: Dataset): { per: string; size: number } {
  if (axis.kind === "frequency") return { per: "harmonic", size: 1 };
  const ms = axis.kind === "calendar" ? YEAR_MS / 12 : 1;
  // Up to the end of the last sample, so that 120 months make a decade
  const count = values.length;
  const span = (distanceAt(axis, count - 1) * count * ms) / (count - 1);
  const [per, size] = units.find(([, length]) => span >= length) ?? units.at(-1)!;
  return { per, size: size / ms };
}

export const trendModule: ModuleDefinition = {
  type: "trend",
  name: "Linear trend",
  group: "Trend",
  description: "Straight line of best fit (ordinary least squares).",
  ports: through,
  params: [],
  label: (step) => trendLabel(step.info),
  run: (inputs) =>
    perDataset(inputs, (d) => {
      const line = fit(d);
      if (!line) return { error: "A trend needs at least two samples, so choose a longer period." };
      const { per, size } = slopeUnit(d);
      const info = { slope: line.slope * size, per, ...(d.valueUnit && { unit: d.valueUnit }) };
      return { output: { ...d, values: d.values.map((_, i) => line.at(i)) }, info };
    }),
};
