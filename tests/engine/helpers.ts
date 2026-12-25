import type { Axis, Dataset, NodeResult, Params, RunContext } from "../../src/engine";
import { modules, monthIndex } from "../../src/engine";
import { runModule } from "../../src/engine/run";

export const DAY = 86_400_000;
export const gap = NaN;

export const monthly = (year: number, month = 1): Axis => ({ kind: "calendar", start: monthIndex(year, month), step: 1 });
export const daily = (date: string): Axis => ({ kind: "fixed", start: Date.parse(date), step: DAY });
export const uneven = (...dates: string[]): Axis => ({ kind: "explicit", times: Float64Array.from(dates, Date.parse) });

export function dataset(values: number[], axis: Axis = monthly(2000), more: Partial<Dataset> = {}): Dataset {
  return { sourceId: "test", name: "Test", axis, values: Float64Array.from(values), history: [], ...more };
}

export const noData: RunContext = { dataset: () => "unknown" };

export function run(type: string, inputs: Dataset[], params: Params = {}, context: RunContext = noData): NodeResult {
  const definition = modules.find((m) => m.type === type);
  if (!definition) throw new Error(`no module ${type}`);
  return runModule(definition, inputs, params, context);
}

/** Runs a module that should give one dataset and no complaints. */
export function runOne(type: string, input: Dataset, params: Params = {}): Dataset {
  const { outputs, issues } = run(type, [input], params);
  if (issues.length) throw new Error(`${type}: ${issues.map((i) => i.message).join("; ")}`);
  if (outputs.length !== 1) throw new Error(`${type}: ${outputs.length} outputs`);
  return outputs[0]!;
}

/** For comparing: gaps as null, so that they show up clearly and compare equal. */
export const list = (values: ArrayLike<number> | undefined, digits = 9): (number | null)[] =>
  Array.from(values ?? [], (v) => (Number.isNaN(v) ? null : Number(v.toFixed(digits)) + 0));
