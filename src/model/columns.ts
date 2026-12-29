// The graph as a table, as the old site had it: a column for each curve, with its data at the top and then its steps.

import type { Change, DocState } from "@sandtreader/collab/protocol";
import { modules, MOST_CURVES, type GraphEdge } from "../engine";
import { isSource, type Part } from "./address-parts";
import { readDocument, wiresInto, withoutRepeats, type PlacedGraph } from "./document";
import { difference, newWire, upstream } from "./edits";
import { arrange, sortNodes } from "./layout";

/** A node as it is in one column. */
export interface Entry extends Part {
  /** Which node it is, or absent if it is new. A node that several curves go through is in all of their columns. */
  id?: string;
}

export interface Column {
  /** Absent until it is chosen. If it isn't a dataset or test signal, it is a node that a column can't show, such as an
   *  Average, and stands for everything that feeds it too. */
  source?: Entry;
  steps: Entry[];
  /** Not drawn, as a wire on the way is switched off. */
  off?: boolean;
  /** The wire into the Graph that brings it. */
  wire?: string;
}

/** What feeds a node, before it is a wire into that. */
type Wire = Pick<GraphEdge, "source" | "disabled">;

/** Those that work on each dataset by itself, as an Average doesn't. */
const stepTypes = new Set(modules.filter((m) => m.ports.length === 2 && m.type !== "average").map((m) => m.type));

/** Whether a node can't be shown in a column, but only stand there for all that feeds it. */
const isOpaque = (type: string) => !stepTypes.has(type) && !isSource(type);

// Reading

/** Undefined if there would be too many columns. `loose` is whether there are nodes that aren't in any, as they don't
 *  feed the Graph. */
export function readColumns(graph: PlacedGraph): { columns: Column[]; loose: boolean } | undefined {
  const output = graph.nodes.find((n) => n.type === "graph");
  if (!output) return { columns: [], loose: graph.nodes.length > 0 };
  const sound = withSoundWires(graph);
  const wires = wiresInto(sound, output.id);
  const counts = countCurves(sound);
  if (wires.reduce((total, wire) => total + counts.get(wire.source)!, 0) > MOST_CURVES) return undefined;
  const columns = wires.flatMap((wire) => followBack(sound, wire).map((column) => ({ ...column, wire: wire.id })));
  return { columns, loose: findLoose(sound, output.id).length > 0 };
}

/** With only the wires that make sense, which are all that the app lets anyone make. */
function withSoundWires(graph: PlacedGraph): PlacedGraph {
  const { onward } = sortNodes(graph);
  return { ...graph, edges: graph.nodes.flatMap(({ id }) => withoutRepeats(wiresInto({ nodes: [], edges: onward }, id))) };
}

/** How many columns each node would make. This looks at each node only once, however many ways there are through it. */
function countCurves(graph: PlacedGraph): Map<string, number> {
  const types = new Map(graph.nodes.map((n) => [n.id, n.type]));
  const counts = new Map<string, number>();
  for (const id of sortNodes(graph).ids) {
    const wires = stepTypes.has(types.get(id)!) ? wiresInto(graph, id) : [];
    counts.set(id, wires.reduce((total, wire) => total + counts.get(wire.source)!, 0) || 1);
  }
  return counts;
}

/** The columns that a wire brings, as far as the node that it is from. */
function followBack(graph: PlacedGraph, { source, disabled }: Wire): Column[] {
  const { id, type, params } = graph.nodes.find((n) => n.id === source)!;
  const entry = { id, type, params };
  const off = disabled && { off: true };
  if (!stepTypes.has(type)) return [{ source: entry, steps: [], ...off }];
  const before = wiresInto(graph, id).flatMap((wire) => followBack(graph, wire));
  return (before.length ? before : [{ steps: [] }]).map((column) => ({ ...column, steps: [...column.steps, entry], ...off }));
}

/** Ids of the nodes that don't feed the Graph. */
function findLoose(sound: PlacedGraph, output: string): string[] {
  const feeders = upstream(sound, output);
  return sound.nodes.filter((n) => !feeders.has(n.id)).map((n) => n.id);
}

// Writing

/** Makes these the columns. Those that have steps in common share nodes, as far as that keeps the curves in order. */
export function writeColumns(state: DocState, columns: Column[]): Change | undefined {
  const before = readDocument(state);
  const output = before.nodes.find((n) => n.type === "graph");
  if (!output) return undefined;
  const { graph, add, connect, wiresOf } = startGraph(before, output.id, columns);
  const ends: Wire[] = [];
  for (const group of groupColumns(columns)) {
    const { steps, off } = group[0]!;
    let wires = group.flatMap(({ source }): Wire[] => {
      return source ? [{ source: add(source, isOpaque(source.type) ? wiresOf(source.id) : [], !steps.length) }] : [];
    });
    steps.forEach((step, i) => (wires = [{ source: add(step, wires, i === steps.length - 1) }]));
    ends.push(...wires.map(({ source }) => ({ source, disabled: off })));
  }
  graph.nodes.push(output);
  connect(ends, output.id);
  return difference(before, hasSameWires(before, graph) ? graph : arrange(graph));
}

/** Puts together neighbours that can share all of their steps, as those then give a curve for each source in turn. */
function groupColumns(columns: Column[]): Column[][] {
  const groups: Column[][] = [];
  for (const column of columns) {
    const group = groups.at(-1);
    if (group && canJoin(group, column)) group.push(column);
    else groups.push([column]);
  }
  return groups;
}

/** Not if the group has the same source already, as there can't be two wires from that to the first step. */
function canJoin(group: Column[], { source, steps, off }: Column): boolean {
  const describeSteps = (list: Entry[]) => list.map((step) => describe(step)).join();
  return source !== undefined && steps.length > 0
    && !off === !group[0]!.off
    && describeSteps(steps) === describeSteps(group[0]!.steps)
    && group.every((other) => other.source && describe(other.source) !== describe(source));
}

/** The same for two nodes if they do the same with the same inputs. An opaque one is the same only as itself, as it stays
 *  as it is whatever its column says. */
function describe({ id, type, params }: Entry, wires: Wire[] = []): string {
  const settings = isOpaque(type) ? id : Object.entries(params).sort(([a], [b]) => (a < b ? -1 : 1));
  return JSON.stringify([type, settings, wires.map((w) => [w.source, w.disabled ?? false])]);
}

/** A graph with only what must stay as it is, and ways to add to it. */
function startGraph(before: PlacedGraph, output: string, columns: Column[]) {
  const sound = withSoundWires(before);
  const wiresOf = (id = "") => wiresInto(sound, id);
  const kept = findKept(before, findLoose(sound, output), columns);
  kept.delete(output);
  const graph: PlacedGraph = {
    nodes: before.nodes.filter((n) => kept.has(n.id)),
    edges: before.edges.filter((e) => kept.has(e.source) && kept.has(e.target)),
  };
  /** Ids of the nodes that columns can go through, by what they are. Of those kept, these are only the ones that columns
   *  went through before, as any other may be a copy that someone has just made to use elsewhere. */
  const alike = new Map<string, string[]>();
  /** Those that are to be wired to the Graph. */
  const ends = new Set<string>();

  const named = new Set(columns.flatMap(({ source, steps }) => [source?.id, ...steps.map((s) => s.id)]));
  for (const node of graph.nodes) if (named.has(node.id)) remember(node.id, describe(node, wiresOf(node.id)));

  function remember(id: string, description: string): void {
    alike.set(description, [...(alike.get(description) ?? []), id]);
  }

  /** Returns the id of a new node, or of one like it if there is one. Two columns can't have the same end, as there
   *  can't be two wires from that to the Graph. */
  function add(entry: Entry, wires: Wire[], isEnd: boolean): string {
    const description = describe(entry, wires);
    const usable = (alike.get(description) ?? []).filter((id) => !isEnd || !ends.has(id));
    const id = usable.find((other) => other === entry.id) ?? usable[0] ?? addNew(entry, wires);
    if (!usable.includes(id)) remember(id, description);
    if (isEnd) ends.add(id);
    return id;
  }

  /** It has the id that its column gives, if that isn't in use, so that it is still the same node if it was changed. */
  function addNew({ id, type, params }: Entry, wires: Wire[]): string {
    const old = before.nodes.find((n) => n.id === id && n.type === type && !graph.nodes.some((other) => other.id === id));
    const node = { id: old?.id ?? crypto.randomUUID(), type, params, position: old?.position ?? { x: 0, y: 0 } };
    graph.nodes.push(node);
    connect(wires, node.id);
    return node.id;
  }

  /** Leaves a node's wires as they were if they come to the same, as there may be gaps in their order. */
  function connect(wires: Wire[], target: string): void {
    const old = wiresOf(target);
    const isSame = old.length === wires.length
      && old.every((w, i) => w.source === wires[i]!.source && !w.disabled === !wires[i]!.disabled);
    graph.edges.push(...(isSame ? old : wires.map((w, order) => newWire(w.source, target, order, w.disabled))));
  }

  return { graph, add, connect, wiresOf };
}

/** Ids of the nodes that aren't in columns: loose ones, opaque ones that columns still have, and all that feeds them. */
function findKept(graph: PlacedGraph, loose: string[], columns: Column[]): Set<string> {
  const opaque = columns.flatMap(({ source }) => (source?.id && isOpaque(source.type) ? source.id : []));
  return upstream(graph, ...loose, ...opaque);
}

/** Then the nodes are the same too, as each has a wire out, but for the loose ones that we leave alone. */
function hasSameWires(before: PlacedGraph, after: PlacedGraph): boolean {
  return after.edges.length === before.edges.length && after.edges.every((e) => before.edges.includes(e));
}
