// How each node is written in an address, for readAddress() and writeAddress(). People have links with these in, so never
// change what one means.

import { indexAt, modules, type GraphNode, type ParamDefinition, type ParamValue } from "../engine";

/** A node before it has a place in the graph. */
export type Part = Omit<GraphNode, "id">;

const definitions = new Map(modules.map((m) => [m.type, m]));
const paramOf = (type: string, name: string) => definitions.get(type)!.params.find((p) => p.name === name)!;

const shapes = paramOf("test-signal", "shape").options!;
const cycles = paramOf("test-signal", "cycles");
/** What "range:1981:2011" stands for. It was once a step, so some links have it, but we no longer write it. */
const rangeSteps = ["from", "to"];

export function isSource(type: string): boolean {
  return definitions.get(type)?.ports.every((p) => p.direction === "output") ?? false;
}

/** A test signal such as "sine:10", or undefined if it isn't one. */
export function readSignal(source: string, tell: (message: string) => void): Part | undefined {
  const [shape = "", number] = source.split(":");
  if (!shapes.includes(shape)) return undefined;
  let count = cycles.default;
  if (number && shape !== "noise") {
    const wanted = readNumber(number, cycles);
    if (wanted !== undefined) count = wanted;
    else tell(`“${source}” needs ${cycles.min} or more cycles, so we have drawn it with ${count}.`);
  }
  return { type: "test-signal", params: { shape, cycles: count } };
}

/** Steps such as "mean:12", one after another. */
export function readSteps(steps: string[], tell: (message: string) => void): Part[] {
  const parts: Part[] = [];
  for (const text of steps) {
    const [name = "", ...values] = text.split(":");
    const wanted = paramsOfStep(name);
    if (!wanted) {
      tell(`There is no step called “${name}”, so we have left it out.`);
      continue;
    }
    const found = wanted.map((param, i) => ({ param, value: readValue(param, values[i]) }));
    const bad = found.find(({ value }) => value === undefined);
    if (bad) {
      tell(`The step “${name}” needs ${whatIsWanted(bad.param, wanted.length)}, so we have left it out.`);
      continue;
    }
    if (name === "range") {
      const ends = found.map(({ value }, i) => ({ type: rangeSteps[i]!, params: { time: value! } }));
      parts.push(...ends.filter((end) => end.params.time));
      continue;
    }
    parts.push({ type: name, params: Object.fromEntries(found.map(({ param, value }) => [param.name, value!])) });
  }
  return parts;
}

/** The opposite. */
export function writePart({ type, params }: Part): string {
  const values = definitions.get(type)?.params.map((p) => writeValue(params[p.name] ?? p.default)) ?? [];
  const [first = "", second = ""] = values;
  if (type === "dataset") return first;
  if (type === "test-signal") return first === "noise" ? first : `${first}:${second}`;
  return [writeValue(type), ...values].join(":").replace(/:+$/, "");
}

/** What the values after a step's name are for, in order, or undefined if there is no such step. */
function paramsOfStep(name: string): ParamDefinition[] | undefined {
  if (name === "range") return rangeSteps.map((type) => paramOf(type, "time"));
  const definition = definitions.get(name);
  return definition?.ports.length === 2 ? definition.params : undefined;
}

function whatIsWanted({ type, min }: ParamDefinition, count: number): string {
  if (type === "time") return count > 1 ? "years or dates" : "a year or a date";
  return min === undefined ? "a number" : `a number, ${min} or more`;
}

/** Undefined if the param can't take it. */
function readValue(param: ParamDefinition, text = ""): ParamValue | undefined {
  return param.type === "time" ? readTime(param, text.trim()) : readNumber(text, param);
}

/** Leaves out colons, which separate values, and the plus sign of 1e+21, which some programs take for a space. */
function writeValue(value: ParamValue): string {
  // Half of a surrogate pair can't be encoded
  return encodeURIComponent(String(value).trim().replace(/[:+]|\p{Surrogate}/gu, ""));
}

/** The number as the old site read it, or undefined if the param can't take it. */
function readNumber(text: string, { type, min = -Infinity }: ParamDefinition): number | undefined {
  const number = /^[\d.-]+(e[+-]?\d+)?$/i.test(text) ? parseFloat(text) : NaN;
  const value = type === "integer" ? Math.trunc(number) : number;
  // Never −0
  return Number.isFinite(value) && value >= min ? value + 0 : undefined;
}

/** A time that indexAt() can read, or "" for a blank. */
function readTime(param: ParamDefinition, text: string): string | undefined {
  if (!text) return text;
  const withColons = text.replace(/T(\d\d)(\d\d)/, "T$1:$2").replace(/(:\d\d)(\d\d)/, "$1:$2");
  // The old site read as much as it could, so 1979-13 was 1979
  const times = [withColons, String(readNumber(text, param))];
  return times.find((time) => indexAt({ kind: "calendar", start: 0, step: 1 }, 0, time) !== undefined);
}
