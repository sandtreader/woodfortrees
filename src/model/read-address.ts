// Turns an address into a graph, such as gistemp/from:1979/mean:12/plot/rss/trend. The old site's addresses were like that
// too, and the rest is new since: see plans/design.md. Whatever is in one, this must cope, as it can come from anyone.

import type { Graph } from "../engine";
import { readSignal, readSteps, type Part } from "./address-parts";
import { findDataset, type Catalogue, type CatalogueEntry, type Unsupported } from "./catalogue";
import { withoutRepeats } from "./document";

/** Something the user should know about their address. */
export interface Notice {
  message: string;
  /** The same graph with a newer dataset. */
  link?: { text: string; path: string };
}

/** One curve as it is in the address. */
interface Curve {
  sources: SourceText[];
  steps: string[];
}

interface SourceText {
  text: string;
  /** Which bit of the address it is. */
  at: number;
  disabled: boolean;
}

/** A wire out of a node. */
interface Wire {
  source: string;
  disabled: boolean;
}

/** What goes into the first step of a curve: a wire, or a source that isn't a node yet. */
interface Start {
  source: string | Part;
  disabled: boolean;
}

/** `path` is what follows /plot/. Whatever can't be drawn is left out, with a notice. */
export function readAddress(path: string, catalogue: Catalogue): { graph: Graph; notices: Notice[] } {
  const { curves, bits } = split(path);
  const { tell, readDataset, notices } = createDatasetReader(bits, catalogue);
  const { graph, add, connect } = createGraph();
  /** What each name stands for, or undefined if none of it can be drawn. */
  const points = new Map<string, Start[] | undefined>();
  /** How many times a point has been given a name, for each to have a scope of its own. */
  let namings = 0;

  /** Undefined if it can't be drawn. */
  function readSource(source: SourceText): Start[] | undefined {
    const { text, disabled } = source;
    if (points.has(text)) return points.get(text)?.map((s) => ({ ...s, disabled: s.disabled || disabled }));
    if (text === "none") return [];
    const part = readSignal(text, tell) ?? readDataset(source);
    return part && [{ source: part, disabled }];
  }

  /** Undefined if none of them can be drawn. */
  function readSources(sources: SourceText[]): Start[] | undefined {
    const found = sources.map(readSource);
    const starts = found.flatMap((s) => s ?? []);
    return starts.length || !found.includes(undefined) ? starts : undefined;
  }

  /** Makes the nodes for some steps, and returns the wires out of the last, or out of the sources if there are no steps.
   *  Those nodes are shared only within the scope. */
  function follow(starts: Start[], steps: string[], scope?: number): Wire[] {
    const parts = readSteps(steps, tell);
    const last = parts.pop();
    let wires = withoutRepeats(starts.map(({ source, disabled }): Wire => {
      return { source: typeof source === "string" ? source : add(source, [], last ? undefined : scope), disabled };
    }));
    for (const part of parts) wires = [{ source: add(part, wires), disabled: false }];
    return last ? [{ source: add(last, wires, scope), disabled: false }] : wires;
  }

  /** Returns the wires into the Graph. */
  function readCurve({ sources, steps }: Curve): Wire[] {
    let starts = readSources(sources);
    /** Steps since the last name. They aren't read until we know that they are needed. */
    let waiting: string[] = [];
    let isDrawn = true;
    for (const step of steps) {
      const [word, name = ""] = step.split(":");
      if (word !== "as") {
        waiting.push(step);
        isDrawn = true;
      } else if (/^[a-z][a-z\d-]*$/i.test(name)) {
        starts = starts && follow(starts, waiting, ++namings);
        points.set(name, starts);
        waiting = [];
        isDrawn = false;
      } else {
        const reason = /^[a-z]/i.test(name) ? "can only have letters, digits and hyphens" : "start with a letter";
        tell(`“${name}” can't be a name, because names ${reason}, so we have left it out.`);
      }
    }
    // Steps with nothing in them are only there if they have a name
    return isDrawn && starts?.length ? follow(starts, waiting) : [];
  }

  const ends = curves.flatMap(readCurve);
  graph.nodes.push({ id: "graph", type: "graph", params: {} });
  connect(withoutRepeats(ends), "graph");
  return { graph, notices: notices() };
}

/** The curves, and the address in bits, each source being one. Joined together, they are the address just as it was. */
function split(path: string): { curves: Curve[]; bits: string[] } {
  const curves: Curve[] = [];
  const bits: string[] = [];
  let curve: Curve | undefined;
  for (const piece of path.split(/(\/|%2F)/i)) {
    const text = decode(piece);
    if (!curve && !["", "/", "plot"].includes(text)) {
      curve = { sources: splitSources(piece, bits), steps: [] };
      curves.push(curve);
      continue;
    }
    bits.push(piece);
    if (text === "plot") curve = undefined;
    else if (text !== "" && text !== "/") curve?.steps.push(text);
  }
  return { curves, bits };
}

/** Adds to `bits` too. */
function splitSources(piece: string, bits: string[]): SourceText[] {
  const sources: SourceText[] = [];
  for (const item of piece.split(/(,|%2C)/i)) {
    const off = /^(~|%7E)/i.exec(item)?.[0] ?? "";
    const source = item.slice(off.length);
    bits.push(off, source);
    const text = decode(source);
    if (text !== "" && text !== ",") sources.push({ text, at: bits.length - 1, disabled: off !== "" });
  }
  return sources;
}

function decode(piece: string): string {
  try {
    return decodeURIComponent(piece);
  } catch {
    return piece;
  }
}

type Found = CatalogueEntry | Unsupported;

/** Finds datasets, and gathers what the user should know. `bits` are those of the address. */
function createDatasetReader(bits: string[], catalogue: Catalogue) {
  /** Each message, with the dataset that it is about if that may have a successor. */
  const messages = new Map<string, Found | undefined>();
  /** Which bits of the address are each dataset. */
  const places = new Map<Found, number[]>();

  function tell(message: string, about?: Found): void {
    if (!messages.has(message)) messages.set(message, about);
  }

  function readDataset({ text, at }: SourceText): Part | undefined {
    const name = text.split(":")[0]!;
    const found = findDataset(catalogue, name) ?? catalogue.unsupported.find((u) => u.id === name);
    if (!found) {
      tell(`There is no dataset called “${text}”, so we have left it out.`);
      return undefined;
    }
    if (!places.has(found)) {
      places.set(found, []);
      warn(found);
    }
    places.get(found)!.push(at);
    return "reason" in found ? undefined : { type: "dataset", params: { id: found.id } };
  }

  /** Says so if a dataset is old. */
  function warn(found: Found): void {
    if ("reason" in found) {
      tell(`We can no longer draw ${found.name}. ${found.reason}`, found);
    } else if (found.status === "retired") {
      const end = found.end ? `, and ends in ${monthName(found.end)}` : "";
      tell(`${found.name} is no longer updated${end}.`, found);
    }
  }

  /** A link to the same address, but with a dataset's successor in its place. */
  function linkToSuccessor(old: Found): Notice["link"] {
    const successor = catalogue.datasets.find((d) => d.id === old.successor);
    if (!successor) return undefined;
    const swapped = [...bits];
    for (const at of places.get(old)!) swapped[at] = encodeURIComponent(successor.id);
    return { text: `Use ${successor.name} instead`, path: `/plot/${swapped.join("")}` };
  }

  /** Only once the whole address has been read, as the links depend on all of it. */
  function notices(): Notice[] {
    return [...messages].map(([message, about]) => {
      const link = about && linkToSuccessor(about);
      return { message, ...(link && { link }) };
    });
  }

  return { tell, readDataset, notices };
}

/** An empty graph, and ways to add to it. */
function createGraph() {
  const graph: Graph = { nodes: [], edges: [] };
  const ids = new Map<string, string>();

  function connect(wires: Wire[], target: string): void {
    wires.forEach(({ source, disabled }, order) => {
      graph.edges.push({ id: `${source}-${target}`, source, target, order, ...(disabled && { disabled }) });
    });
  }

  /** Returns the id of a new node, or of the one there is already if it is the same and in the same scope. This is how
   *  curves share nodes as far as they start the same. */
  function add({ type, params }: Part, wires: Wire[], scope = 0): string {
    const key = JSON.stringify([scope, type, params, wires.map((w) => [w.source, w.disabled])]);
    const existing = ids.get(key);
    if (existing) return existing;
    const id = `n${ids.size + 1}`;
    ids.set(key, id);
    graph.nodes.push({ id, type, params });
    connect(wires, id);
    return id;
  }

  return { graph, add, connect };
}

/** "December 2021", from "2021-12" or "2021-12-31". */
function monthName(date: string): string {
  return new Date(date.slice(0, 7)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}
