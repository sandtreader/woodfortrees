import type { Axis } from "../engine";

/** In ms, longest first. */
const UNITS: [string, number][] = [
  ["week", 604_800_000], ["day", 86_400_000], ["hour", 3_600_000], ["minute", 60_000], ["second", 1000],
];

/** How long so many samples last, e.g. "1 year", or undefined if that isn't clear: samples that are uneven, or not the
 *  same length apart in every dataset. */
export function spanText(axes: Axis[], samples: number): string | undefined {
  const [first, ...rest] = axes;
  if (first?.kind !== "calendar" && first?.kind !== "fixed") return undefined;
  if (rest.some((axis) => axis.kind !== first.kind || axis.step !== first.step)) return undefined;
  const length = samples * first.step;
  if (first.kind === "calendar") return length % 12 === 0 ? count(length / 12, "year") : count(length, "month");
  const [unit, ms] = UNITS.find(([, ms]) => length % ms === 0) ?? [];
  return unit ? count(length / ms!, unit) : `${length} ms`;
}

const count = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;
