import { readFileSync } from "node:fs";
import type { DocState } from "@sandtreader/collab/protocol";
import type { Graph } from "../../src/engine";
import type { Catalogue } from "../../src/model/catalogue";
import { readDocument, toDocument, wiresInto, type PlacedNode } from "../../src/model/document";
import { NODE, SPACING } from "../../src/model/layout";

// The real list of datasets, as the fetcher would put it in the catalogue
const sources = JSON.parse(readFileSync("fetch/sources.json", "utf8"));
export const catalogue: Catalogue = {
  datasets: sources.datasets.map((d: { family: string }) => {
    const entry = { ...sources.families[d.family], ...d };
    return { ...entry, status: entry.retired ? "retired" : "live", start: "1850-01", end: "2021-12" };
  }),
  unsupported: sources.unsupported,
};

const kinds: Record<string, string> = { d: "dataset", m: "mean", o: "offset", g: "graph" };

/** A document from wires, such as "d1>m m>g". The first letter of a node says what it is, and a "!" that a wire is off.
 *  Wires into a node are in the order given. Nodes are in a row, unless `places` says how many along and down. */
export function make(wires: string, places: Record<string, [number, number]> = {}): DocState {
  const ends = wires.split(" ").map((w) => w.replace("!", "").split(">"));
  const ids = [...new Set(ends.flat())];
  const orders = new Map<string, number>();
  return toDocument({
    nodes: ids.map((id, i) => {
      const [x, y] = places[id] ?? [i, 0];
      return { id, type: kinds[id[0]!]!, params: {}, position: { x: x * SPACING.x, y: y * SPACING.y } };
    }),
    edges: ends.flatMap(([source, target], i) => {
      if (!target) return [];
      const order = orders.get(target) ?? 0;
      orders.set(target, order + 1);
      return [{ id: `${source}-${target}`, source: source!, target, order, ...(wires.split(" ")[i]!.endsWith("!") && { disabled: true }) }];
    }),
  });
}

/** The wires of a document as make() takes them, with those into the same node in order. `names` is for new nodes. */
export function wires(state: DocState, names: Record<string, string> = {}): string {
  const { nodes, edges } = readDocument(state);
  const name = (id: string) => names[id] ?? id;
  const wired = [...edges]
    .sort((a, b) => name(a.target).localeCompare(name(b.target)) || a.order - b.order)
    .map((e) => `${name(e.source)}>${name(e.target)}${e.disabled ? "!" : ""}`);
  const loose = nodes.filter((n) => !edges.some((e) => e.source === n.id || e.target === n.id)).map((n) => name(n.id));
  return [...wired, ...loose].join(" ");
}

export const node = (state: DocState, id: string) => readDocument(state).nodes.find((n) => n.id === id)!;

/** Pairs of nodes that are on top of each other. */
export function overlaps(nodes: PlacedNode[]): string[] {
  return nodes.flatMap((a, i) => nodes.slice(i + 1)
    .filter((b) => Math.abs(a.position.x - b.position.x) < NODE.width && Math.abs(a.position.y - b.position.y) < NODE.height)
    .map((b) => `${a.id} and ${b.id}`));
}

/** Each curve as what it goes through, from the end back: "mean(12)[dataset(gistemp) ~dataset(rss)]", where "~" is a wire
 *  that is off. `loose` has the nodes that go nowhere, and `count` is of all but the Graph. */
export function describeGraph(graph: Graph): { curves: string[]; loose: string[]; count: number } {
  const inputs = (id: string) => wiresInto(graph, id).map((e) => (e.disabled ? "~" : "") + text(e.source));
  const text = (id: string): string => {
    const { type, params } = graph.nodes.find((n) => n.id === id)!;
    const wired = inputs(id);
    return `${type}(${Object.values(params).join(",")})${wired.length ? `[${wired.join(" ")}]` : ""}`;
  };
  const steps = graph.nodes.filter((n) => n.type !== "graph");
  return {
    curves: inputs(graph.nodes.find((n) => n.type === "graph")!.id),
    loose: steps.filter((n) => !graph.edges.some((e) => e.source === n.id)).map((n) => text(n.id)),
    count: steps.length,
  };
}
