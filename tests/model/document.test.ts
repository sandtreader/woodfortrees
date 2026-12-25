import { applyChange } from "@sandtreader/collab/protocol";
import { describe, expect, it } from "vitest";
import { readDocument, toDocument, type PlacedGraph } from "../../src/model/document";
import { make } from "./helpers";

const graph: PlacedGraph = {
  nodes: [
    { id: "a", type: "dataset", params: { id: "gistemp" }, position: { x: 0, y: 10 } },
    { id: "b", type: "mean", params: { samples: 12 }, position: { x: 200, y: 10 } },
    { id: "c", type: "graph", params: {}, position: { x: 400, y: 10 } },
  ],
  edges: [
    { id: "a-b", source: "a", target: "b", order: 0 },
    { id: "b-c", source: "b", target: "c", order: 1, disabled: true },
  ],
};

describe("the document", () => {
  it("is a flat map of nodes and wires", () => {
    const { entities } = toDocument(graph);
    expect(entities.b).toEqual({ kind: "node", props: { type: "mean", position: [200, 10], "param.samples": 12 } });
    expect(entities["b-c"]).toEqual({ kind: "edge", props: { source: "b", target: "c", order: 1, disabled: true } });
    expect(entities["a-b"]!.props).toEqual({ source: "a", target: "b", order: 0 });
  });

  it("reads back as the same graph", () => {
    expect(readDocument(toDocument(graph))).toEqual(graph);
    expect(readDocument(JSON.parse(JSON.stringify(toDocument(graph))))).toEqual(graph);
  });

  it("gives the same objects for whatever hasn't changed", () => {
    const before = toDocument(graph);
    const after = applyChange(before, { type: "props_changed", id: "b", props: { "param.samples": 60 } });
    const [old, now] = [readDocument(before), readDocument(after)];
    expect(now.nodes[1]!.params).toEqual({ samples: 60 });
    expect(now.nodes[0]).toBe(old.nodes[0]);
    expect(now.edges[0]).toBe(old.edges[0]);
  });

  it("leaves out what makes no sense", () => {
    const state = make("d>g");
    state.entities.lost = { kind: "edge", props: { source: "d", target: "nowhere", order: 0 } };
    state.entities.half = { kind: "edge", props: { source: "d" } };
    state.entities.blank = { kind: "node", props: {} };
    state.entities.other = { kind: "comment", props: { text: "hello" } };
    state.entities.bare = { kind: "node", props: { type: "mean", "param.samples": 12, "param.odd": [1], position: "here" } };
    const { nodes, edges } = readDocument(state);
    expect(nodes.map((n) => n.id)).toEqual(["d", "g", "bare"]);
    expect(edges.map((e) => e.id)).toEqual(["d-g"]);
    expect(nodes[2]).toEqual({ id: "bare", type: "mean", params: { samples: 12 }, position: { x: 0, y: 0 } });
  });
});
