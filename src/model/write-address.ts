// Turns a graph into an address that readAddress() makes the same graph from, all but the layout. Writing
// that graph gives the same address again. plans/design.md has the format.

import type { GraphEdge, GraphNode } from "../engine";
import { isSource, writePart } from "./address-parts";
import { wiresInto, withoutRepeats, type PlacedGraph } from "./document";
import { sortNodes } from "./layout";

/** A node as it will be in the address, where nodes that are the same become one. */
interface Point {
  node: GraphNode;
  inputs: Input[];
  /** Ids of the nodes that it feeds, as they are in the graph. */
  feeds: Set<string>;
}

interface Input {
  from: Point;
  disabled: boolean;
}

/** The path that follows /plot/ for a graph. */
export function writeAddress(graph: PlacedGraph): string {
  const { points, curves } = mergeNodes(graph);
  const mustHaveName = findNamed(points, curves);
  const newName = createNames(points);
  const names = new Map<Point, string>();
  const definitions: string[] = [];
  /** The whole of the way to each point that has no name. */
  const texts = new Map<Point, string>();
  const written = new Set<string>();

  const refer = ({ from, disabled }: Input) => (disabled ? "~" : "") + (names.get(from) ?? texts.get(from)!);

  function write({ node, inputs }: Point): string {
    if (isSource(node.type)) return writePart(node);
    const before = inputs[0]?.from;
    const afterRange = before?.node.type === "range" && !names.has(before);
    return `${inputs.map(refer).join(",") || "none"}/${writePart(node, afterRange)}`;
  }

  for (const point of points) {
    const text = write(point);
    // The reader would make one node of two that say the same
    if (mustHaveName.has(point) || written.has(text)) {
      const name = newName();
      names.set(point, name);
      definitions.push(`${text}/as:${name}`);
    } else {
      written.add(text);
      texts.set(point, text);
    }
  }
  return [...definitions, ...curves.map(refer)].join("/plot/") || "none";
}

/** The wires that an address can have. The app doesn't let anyone make any others. */
function findWires(graph: PlacedGraph, nodes: Map<string, GraphNode>, output?: GraphNode): GraphEdge[] {
  const edges = graph.edges.filter((e) => {
    const from = nodes.get(e.source);
    const to = nodes.get(e.target);
    return from && from.type !== "graph" && to && (to === output || (to.type !== "graph" && !isSource(to.type)));
  });
  return sortNodes({ nodes: graph.nodes, edges }).onward;
}

/** Everything but the Graph, each point after all that feed it, and the wires into the Graph. */
function mergeNodes(graph: PlacedGraph): { points: Point[]; curves: Input[] } {
  const nodes = new Map(graph.nodes.map((n) => [n.id, n]));
  const output = graph.nodes.find((n) => n.type === "graph");
  const edges = findWires(graph, nodes, output);
  const feeds = new Map(graph.nodes.map((n) => [n.id, new Set<string>()]));
  for (const { source, target } of edges) feeds.get(source)!.add(target);
  // From the Graph back, so that the names don't depend on the order of the nodes, which reading an address may change
  const loose = graph.nodes.filter((n) => n.type !== "graph" && !feeds.get(n.id)!.size);
  const { ids } = sortNodes({ nodes: output ? [output, ...loose] : loose, edges });

  const points = new Map<string, Point>();
  /** Points that say the same but can't be merged, by what they say. */
  const alike = new Map<string, Point[]>();
  let curves: Input[] = [];
  for (const id of ids) {
    const node = nodes.get(id)!;
    const inputs = withoutRepeats(wiresInto({ nodes: [], edges }, id)).map((e): Input => {
      return { from: points.get(e.source)!, disabled: e.disabled ?? false };
    });
    if (node === output) {
      curves = inputs;
      continue;
    }
    const point = { node, inputs, feeds: feeds.get(id)! };
    const key = JSON.stringify([node.type, writePart(node), inputs.map((i) => [i.from.node.id, i.disabled])]);
    if (!alike.has(key)) alike.set(key, []);
    const twin = alike.get(key)!.find((other) => canMerge(point, other));
    if (twin) for (const fed of point.feeds) twin.feeds.add(fed);
    else alike.get(key)!.push(point);
    points.set(id, twin ?? point);
  }
  return { points: [...new Set(points.values())], curves };
}

/** Not if they feed the same node, as that would then have one curve fewer. Not if either feeds nothing, as it would
 *  vanish, and it may be a copy just made. */
function canMerge(a: Point, b: Point): boolean {
  return a.feeds.size > 0 && b.feeds.size > 0 && ![...a.feeds].some((id) => b.feeds.has(id));
}

/** The points that can't be written without a name. */
function findNamed(points: Point[], curves: Input[]): Set<Point> {
  const named = new Set(points.filter((p) => !p.feeds.size || (!isSource(p.node.type) && !p.inputs.length)));
  const needName = (inputs: Input[]) => {
    for (const { from } of inputs) if (!isSource(from.node.type)) named.add(from);
  };
  // A list has only sources and names in it, and only those can have a ~
  for (const { inputs } of points) needName(inputs.length > 1 ? inputs : inputs.filter((i) => i.disabled));
  needName(curves.filter((i) => i.disabled));
  return named;
}

/** Gives a to z, then a2 to z2, and so on, but not what a source is called. */
function createNames(points: Point[]): () => string {
  const taken = new Set(points.map(({ node }) => writePart(node)));
  let count = 0;
  return function next(): string {
    const round = Math.floor(count / 26);
    const name = String.fromCharCode(97 + (count++ % 26)) + (round ? round + 1 : "");
    return taken.has(name) ? next() : name;
  };
}
