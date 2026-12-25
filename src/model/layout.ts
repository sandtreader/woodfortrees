import type { Graph, GraphEdge } from "../engine";
import { wiresInto, type PlacedGraph } from "./document";

/** Every node is the same size, in px at full zoom. */
export const NODE = { width: 148, height: 48 };
/** From one node to the next. */
export const SPACING = { x: 196, y: 72 };

/** Gives each node a place: sources on the left, the Graph on the right, and curves from top to bottom in order. */
export function arrange(graph: Graph): PlacedGraph {
  const { ids, onward } = sortNodes(graph);
  const columns = findColumns(graph, ids, onward);
  const rows = findRows({ ...graph, edges: onward });
  const nodes = graph.nodes.map((n) => {
    return { ...n, position: { x: columns.get(n.id)! * SPACING.x, y: rows.get(n.id)! * SPACING.y } };
  });
  return { nodes, edges: graph.edges };
}

/** The ids of the nodes, each after all that feed it, and the wires that go onward in that order, which is all of them
 *  unless there are loops. */
export function sortNodes(graph: Graph): { ids: string[]; onward: GraphEdge[] } {
  const seen = new Set<string>();
  const places = new Map<string, number>();
  function visit(id: string): void {
    if (seen.has(id)) return;
    seen.add(id);
    for (const { source } of wiresInto(graph, id)) visit(source);
    places.set(id, places.size);
  }
  for (const { id } of graph.nodes) visit(id);
  return { ids: [...places.keys()], onward: graph.edges.filter((e) => places.get(e.source)! < places.get(e.target)!) };
}

/** Sources are on the left, and the Graph is to the right of everything. A step is as far right as it can be, so that a
 *  short curve's long wire is in its own row, before its steps, and not behind the steps of others. */
function findColumns({ nodes }: Graph, ids: string[], onward: GraphEdge[]): Map<string, number> {
  const earliest = new Map<string, number>();
  for (const id of ids) {
    const before = onward.filter((e) => e.target === id).map((e) => earliest.get(e.source)!);
    earliest.set(id, Math.max(-1, ...before) + 1);
  }
  const outputs = nodes.filter((n) => n.type === "graph").map((n) => n.id);
  const last = Math.max(-1, ...ids.filter((id) => !outputs.includes(id)).map((id) => earliest.get(id)!)) + 1;

  const columns = new Map<string, number>(outputs.map((id) => [id, last]));
  for (const id of [...ids].reverse()) {
    if (columns.has(id)) continue;
    const after = onward.filter((e) => e.source === id).map((e) => columns.get(e.target)!);
    const isStep = earliest.get(id)! > 0 && after.length > 0;
    columns.set(id, isStep ? Math.min(...after) - 1 : earliest.get(id)!);
  }
  return columns;
}

/** Works back from the Graph, and then from any other node that goes nowhere. Each way back gets a row of its own, and
 *  each node is halfway between the first and last ways into it. There must be no loops. */
function findRows(graph: Graph): Map<string, number> {
  const rows = new Map<string, number>();
  let free = 0;
  /** Returns the row for a wire from this node. */
  function place(id: string): number {
    // It has a place on another way, and this wire must go round whatever is there
    if (rows.has(id)) return free++;
    const before = wiresInto(graph, id).map((e) => place(e.source));
    const row = before.length ? (before[0]! + before.at(-1)!) / 2 : free++;
    rows.set(id, row);
    return row;
  }
  const ends = graph.nodes.filter((n) => !graph.edges.some((e) => e.source === n.id));
  const isOutput = (type: string) => Number(type === "graph");
  for (const { id } of ends.sort((a, b) => isOutput(b.type) - isOutput(a.type))) place(id);
  return rows;
}
