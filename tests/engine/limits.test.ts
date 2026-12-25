import { describe, expect, it } from "vitest";
import type { Dataset, GraphEdge, GraphNode, NodeResult } from "../../src/engine";
import { createEngine } from "../../src/engine";
import { dataset } from "./helpers";

const engine = (values = [1]) => createEngine({ dataset: () => dataset(values, undefined, { name: "One" }) });
const outputs = (results: Map<string, NodeResult>): Dataset[] => [...results.values()].flatMap((r) => r.outputs);

/** A graph where each layer of nodes is wired to all of the layer before. */
function layers(...types: string[][]): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const nodes = types.map((layer, i) => layer.map((type, k) => ({ id: `${i}-${k}`, type, params: {} })));
  const edges = nodes.slice(1).flatMap((layer, i) =>
    layer.flatMap((to) => nodes[i]!.map((from, order) => ({ id: `${from.id}>${to.id}`, source: from.id, target: to.id, order }))));
  return { nodes: nodes.flat(), edges };
}

describe("curves too small for their samples to matter", () => {
  it("still can't be without number", () => {
    const ten = new Array(10).fill("offset");
    const graph = layers(["dataset"], ten, ten, ...new Array(970).fill(["offset"]));
    const results = engine().evaluate(graph, graph.nodes.map((n) => n.id));
    expect(outputs(results).length).toBeLessThanOrEqual(20_000);
    const problems = [...results.values()].flatMap((r) => r.issues.map((i) => i.message));
    expect(problems).toEqual(["This graph has too much data in it, so take away some of its nodes."]);
  });

  it("can't have names that double with each average", () => {
    const pair = ["average", "average"];
    const graph = layers(["dataset", "dataset"], ...new Array(20).fill(pair), ["graph"]);
    const names = outputs(engine().evaluate(graph)).map((d) => d.name);
    expect(Math.max(...names.map((n) => n.length))).toBeLessThan(1100);
    expect(names).toContain("Average of One, One");
    expect(names.at(-1)).toMatch(/^Average of Average of .*…$/);
  });
});

describe("nodes that are given much and give little", () => {
  it("count for what they are given", () => {
    const ten = new Array(10).fill("offset");
    // Each Compress is given 100 curves of 10,000 samples, and gives a twelfth of that
    const graph = layers(["dataset"], ten, ten, new Array(30).fill("compress"));
    const results = engine(new Array(10_000).fill(1)).evaluate(graph, graph.nodes.map((n) => n.id));
    expect([...results.values()].filter((r) => r.issues.length)).toHaveLength(12);
  });
});
