// What each choice in the table does to its column. Nothing here changes the column it is given: each returns a new one.

import { modules, type Params, type ParamValue } from "../engine";
import type { Column, Entry } from "../model/columns";

/** What comes before a test signal's shape in its option. No dataset's id can have a colon in it. */
const SIGNAL = "test-signal:";

/** The value of the option for a source: a dataset's id, or "test-signal:sine". "" is for none. */
export function sourceValue(source: Entry | undefined): string {
  if (!source) return "";
  const { id, shape } = paramsFor(source.type, source.params);
  if (source.type === "dataset") return String(id);
  return source.type === "test-signal" ? signalValue(String(shape)) : `${source.type}:`;
}

export const signalValue = (shape: string) => SIGNAL + shape;

/** `value` is from an option. */
export function withSource(column: Column, value: string): Column {
  const { source } = column;
  const chosen = value.startsWith(SIGNAL)
    ? become(source, "test-signal", { shape: value.slice(SIGNAL.length) })
    : become(source, "dataset", { id: value });
  return { ...column, source: chosen };
}

export function withCycles(column: Column, cycles: number): Column {
  return column.source ? { ...column, source: withSetting(column.source, "cycles", cycles) } : column;
}

/** Makes one step another kind, adds one if there is none there yet, or takes it out if the type is "". */
export function withStep(column: Column, at: number, type: string): Column {
  const { steps } = column;
  const chosen = type ? [become(steps[at], type)] : [];
  return { ...column, steps: [...steps.slice(0, at), ...chosen, ...steps.slice(at + 1)] };
}

export function withParam(column: Column, at: number, name: string, value: ParamValue): Column {
  return { ...column, steps: column.steps.map((step, i) => (i === at ? withSetting(step, name, value) : step)) };
}

function withSetting(entry: Entry, name: string, value: ParamValue): Entry {
  return { ...entry, params: { ...entry.params, [name]: value } };
}

/** It keeps the settings that both kinds have, and is the same node only if it is still the same kind. */
function become(old: Entry | undefined, type: string, chosen: Params = {}): Entry {
  const id = old?.type === type ? old.id : undefined;
  return { ...(id !== undefined && { id }), type, params: { ...paramsFor(type, old?.params ?? {}), ...chosen } };
}

/** All the settings that this kind has, with defaults for those not given. */
function paramsFor(type: string, given: Params): Params {
  const params = modules.find((m) => m.type === type)?.params ?? [];
  return Object.fromEntries(params.map((p) => [p.name, given[p.name] ?? p.default]));
}
