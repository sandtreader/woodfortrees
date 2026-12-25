import { indexAt, sliceAxis } from "../axis";
import type { Dataset, Issue, ModuleOutput, Params, ParamValue, PortDefinition, StepInfo } from "../types";

export const source: PortDefinition[] = [{ name: "out", direction: "output" }];
export const through: PortDefinition[] = [
  { name: "in", direction: "input" },
  { name: "out", direction: "output" },
];
export const sink: PortDefinition[] = [{ name: "in", direction: "input" }];

// Working on datasets one by one

/** What became of one dataset: a new one, perhaps with something for its history, or what went wrong. */
export type Outcome = { output: Dataset; info?: StepInfo } | { error: string };

/** Does the same to each dataset. One that goes wrong doesn't stop the rest. */
export function perDataset(inputs: Dataset[], work: (d: Dataset) => Outcome): ModuleOutput {
  const outputs: Dataset[] = [];
  const info: (StepInfo | undefined)[] = [];
  const issues: Issue[] = [];
  for (const input of inputs) {
    const outcome = work(input);
    if ("error" in outcome) {
      issues.push({ severity: "error", message: outcome.error, dataset: input.name });
    } else {
      outputs.push(outcome.output);
      info.push(outcome.info);
    }
  }
  return { outputs, issues, info };
}

/** Samples `from` up to but not including `to`. */
export function cut(d: Dataset, from: number, to: number): Dataset {
  return {
    ...d,
    axis: sliceAxis(d.axis, from, to),
    values: d.values.slice(from, to),
    ...(d.imag && { imag: d.imag.slice(from, to) }),
  };
}

/** The samples that `from` and `to` params cover, not including `to`, or what is wrong with them. */
export function period(d: Dataset, params: Params): { from: number; to: number } | { error: string } {
  const count = d.values.length;
  const start = trimmed(params.from);
  const end = trimmed(params.to);
  const from = start ? indexAt(d.axis, count, start) : 0;
  const to = end ? indexAt(d.axis, count, end) : count;
  if (from === undefined) return unreadable(d, start);
  if (to === undefined) return unreadable(d, end);
  return { from, to };
}

function unreadable(d: Dataset, text: string): { error: string } {
  return d.axis.kind === "frequency"
    ? { error: `“${text}” is not a harmonic, so use a number such as 25.` }
    : { error: `“${text}” is not a time we can read, so use a year such as 1979 or a date such as 1979-06-15.` };
}

const trimmed = (value: ParamValue | undefined) => String(value ?? "").trim();

// Averaging

/** The total of the values that are there, and how many there are. */
export function tally(values: Float64Array): { sum: number; present: number } {
  let sum = 0;
  let present = 0;
  for (const v of values) {
    if (Number.isNaN(v)) continue;
    sum += v;
    present++;
  }
  return { sum, present };
}

/** The mean of `n` samples of which only some are present: NaN if under half are. */
export function meanIfHalf(sum: number, present: number, n: number): number {
  return present * 2 >= n ? sum / present : NaN;
}

/** The mean of every `n` samples in a row, so `n - 1` fewer than there are values.
 *
 *  A total that adds new samples and takes off old ones would gather rounding errors as it goes. Instead each mean is
 *  the end of one block of `n` samples plus the start of the next, both added up afresh for each block. */
export function runningMean(values: Float64Array, n: number): Float64Array {
  const count = Math.max(0, values.length - n + 1);
  const means = new Float64Array(count);
  if (!count) return means;
  // For each sample in a block, the tally from there to the block's end
  const sums = new Float64Array(n + 1);
  const presents = new Float64Array(n + 1);
  for (let block = 0; block < count; block += n) {
    for (let i = n - 1; i >= 0; i--) {
      const v = values[block + i]!;
      const missing = Number.isNaN(v);
      sums[i] = sums[i + 1]! + (missing ? 0 : v);
      presents[i] = presents[i + 1]! + (missing ? 0 : 1);
    }
    let sum = 0;
    let present = 0;
    for (let i = 0; i < n && block + i < count; i++) {
      means[block + i] = meanIfHalf(sums[i]! + sum, presents[i]! + present, n);
      const next = values[block + n + i]!;
      if (Number.isNaN(next)) continue;
      sum += next;
      present++;
    }
  }
  return means;
}

/** Which sample of `n` their mean is placed at. */
export const middle = (n: number) => Math.floor(n / 2);

// Legend text

/** "from 1979", "to 2010" or "1979 to 2010", after an optional word; "" if neither end is set. */
export function span(word: string, params: Params): string {
  const from = trimmed(params.from);
  const to = trimmed(params.to);
  if (!from && !to) return "";
  const text = from && to ? `${from} to ${to}` : from ? `from ${from}` : `to ${to}`;
  return word ? `${word} ${text}` : text;
}

/** A number with a real minus sign if it is negative: "0.3", "−0.3". */
export function plain(value: ParamValue | undefined): string {
  return String(value ?? "").replace(/^-/, "−");
}

/** A number with its sign, using a real minus: "+0.3", "−0.3". */
export function signed(value: ParamValue | undefined): string {
  const text = plain(value);
  return !text || text.startsWith("−") ? text : `+${text}`;
}

/** "trend +0.192 °C/decade", to three significant figures, or "trend +0.192 per decade" if there is no unit. From
 *  the info left by the Trend module: `slope`, `per`, and `unit` if the dataset has one. */
export function trendLabel(info: StepInfo | undefined): string {
  if (!info) return "trend";
  const { slope, per, unit } = info;
  const size = signed(Number(Number(slope).toPrecision(3)));
  return unit ? `trend ${size} ${unit}/${per}` : `trend ${size} per ${per}`;
}
