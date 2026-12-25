// Turns an address from the old site into a graph, such as gistemp/from:1979/mean:12/plot/rss/trend.

import { modules, type Graph, type GraphNode, type ParamDefinition, type Params } from "../engine";
import { findDataset, type Catalogue, type CatalogueEntry, type Unsupported } from "./catalogue";

/** Something the user should know about their address. */
export interface Notice {
  message: string;
  /** The same graph with a newer dataset. */
  link?: { text: string; path: string };
}

type Tell = (message: string, link?: Notice["link"]) => void;

/** One curve as it is in the address. */
interface Curve {
  source: string;
  /** Which piece of the address the source is. */
  at: number;
  steps: string[];
}

/** A node before it has a place in the graph. */
type Part = Omit<GraphNode, "id">;

/** Modules the old site didn't have. */
const added = ["baseline", "average"];

/** What each old step is now: a module, and the param that its number sets, if it takes one. */
const oldSteps = new Map<string, { type: string; param?: ParamDefinition }>();
for (const { type, ports, params } of modules) {
  if (type === "range") for (const param of params) oldSteps.set(param.name, { type, param });
  else if (ports.length === 2 && !added.includes(type)) oldSteps.set(type, { type, param: params[0] });
}

const signalParams = modules.find((m) => m.type === "test-signal")!.params;
const shapes = signalParams.find((p) => p.name === "shape")!.options!;
const cycles = signalParams.find((p) => p.name === "cycles")!;

/** `path` is what follows /plot/. Whatever can't be drawn is left out, with a notice. */
export function readOldUrl(path: string, catalogue: Catalogue): { graph: Graph; notices: Notice[] } {
  const notices: Notice[] = [];
  const tell: Tell = (message, link) => {
    if (!notices.some((n) => n.message === message)) notices.push({ message, ...(link && { link }) });
  };

  // Keeps the slashes, so that a link can put the address back together as it was
  const pieces = path.split(/(\/|%2F)/i);
  const curves = readCurves(pieces);
  const lookUp = (source: string) => {
    const name = source.split(":")[0]!;
    return findDataset(catalogue, name) ?? catalogue.unsupported.find((u) => u.id === name);
  };

  /** A link to the same address, but with a dataset's successor in its place. */
  function linkToSuccessor(old: CatalogueEntry | Unsupported): Notice["link"] {
    const successor = catalogue.datasets.find((d) => d.id === old.successor);
    if (!successor) return undefined;
    const swapped = [...pieces];
    for (const { source, at } of curves) if (lookUp(source) === old) swapped[at] = encodeURIComponent(successor.id);
    return { text: `Use ${successor.name} instead`, path: `/plot/${swapped.join("")}` };
  }

  function readSource(source: string): Part | undefined {
    const signal = readSignal(source, tell);
    if (signal) return signal;
    const found = lookUp(source);
    if (!found) {
      tell(`There is no dataset called “${source}”, so we have left it out.`);
      return undefined;
    }
    if ("reason" in found) {
      tell(`We can no longer draw ${found.name}. ${found.reason}`, linkToSuccessor(found));
      return undefined;
    }
    if (found.status === "retired") {
      const end = found.end ? `, and ends in ${monthName(found.end)}` : "";
      tell(`${found.name} is no longer updated${end}.`, linkToSuccessor(found));
    }
    return { type: "dataset", params: { id: found.id } };
  }

  const chains: Part[][] = [];
  for (const { source, steps } of curves) {
    const start = readSource(source);
    if (start) chains.push([start, ...readSteps(steps, tell)]);
  }
  return { graph: toGraph(chains), notices };
}

function readCurves(pieces: string[]): Curve[] {
  const curves: Curve[] = [];
  let curve: Curve | undefined;
  for (const [at, piece] of pieces.entries()) {
    const text = decode(piece);
    if (text === "" || text === "/") continue;
    if (text === "plot") {
      curve = undefined;
    } else if (curve) {
      curve.steps.push(text);
    } else {
      curve = { source: text, at, steps: [] };
      curves.push(curve);
    }
  }
  // The old site's form put in a "none" for a curve not yet chosen
  return curves.filter((c) => c.source !== "none");
}

function decode(piece: string): string {
  try {
    return decodeURIComponent(piece);
  } catch {
    return piece;
  }
}

/** A test signal such as "sine:10", or undefined if it isn't one. */
function readSignal(source: string, tell: Tell): Part | undefined {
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

function readSteps(steps: string[], tell: Tell): Part[] {
  const parts: Part[] = [];
  for (const text of steps) {
    const [name = "", number] = text.split(":");
    const step = oldSteps.get(name);
    if (!step) {
      tell(`There is no step called “${name}”, so we have left it out.`);
      continue;
    }
    const { type, param } = step;
    const params: Params = type === "range" ? { from: "", to: "" } : {};
    if (param) {
      const value = readNumber(number, param);
      if (value === undefined) {
        const least = param.min === undefined ? "" : `, ${param.min} or more`;
        tell(`The step “${name}” needs a number${least}, so we have left it out.`);
        continue;
      }
      params[param.name] = param.type === "time" ? String(value) : value;
    }
    // A from and a to side by side make one Range
    const last = parts.at(-1);
    if (type === "range" && last?.type === type && last.params[name] === "") last.params[name] = params[name]!;
    else parts.push({ type, params });
  }
  return parts;
}

/** The number as the old site read it, or undefined if the param can't take it. */
function readNumber(text = "", { type, min = -Infinity }: ParamDefinition): number | undefined {
  const number = /^[\d.-]+$/.test(text) ? parseFloat(text) : NaN;
  const value = type === "integer" ? Math.trunc(number) : number;
  return Number.isFinite(value) && value >= min ? value : undefined;
}

/** Curves share nodes as far as they start the same, and a curve that is there twice is drawn once. */
function toGraph(chains: Part[][]): Graph {
  const graph: Graph = { nodes: [], edges: [] };
  const ids = new Map<string, string>();

  function connect(source: string, target: string, order: number): void {
    graph.edges.push({ id: `${source}-${target}`, source, target, order });
  }

  /** The node for the next part of a curve, new unless another curve has already been this way. */
  function follow(before: string, part: Part): string {
    const key = JSON.stringify([before, part.type, part.params]);
    const existing = ids.get(key);
    if (existing) return existing;
    const id = `n${ids.size + 1}`;
    ids.set(key, id);
    graph.nodes.push({ id, ...part });
    if (before) connect(before, id, 0);
    return id;
  }

  const ends = new Set(chains.map((chain) => chain.reduce(follow, "")));
  graph.nodes.push({ id: "graph", type: "graph", params: {} });
  [...ends].forEach((id, order) => connect(id, "graph", order));
  return graph;
}

/** "December 2021", from "2021-12" or "2021-12-31". */
function monthName(date: string): string {
  return new Date(date.slice(0, 7)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}
