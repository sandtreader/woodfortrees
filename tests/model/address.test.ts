import { describe, expect, it } from "vitest";
import { openAddress } from "../../src/model/address";
import { readDocument, toDocument, type PlacedGraph } from "../../src/model/document";
import { arrange } from "../../src/model/layout";
import { readAddress } from "../../src/model/read-address";
import { catalogue } from "./helpers";

const open = (path: string, saved?: unknown) => openAddress(path, saved, catalogue);
const datasets = (graph: PlacedGraph) => graph.nodes.filter((n) => n.type === "dataset").map((n) => n.params.id);

describe("the graph for an address", () => {
  it("is what the address says, laid out", () => {
    const { graph, notices } = open("/plot/gistemp/mean:12/plot/wti");
    expect(graph).toEqual(arrange(readAddress("gistemp/mean:12/plot/wti", catalogue).graph));
    expect(notices).toEqual(readAddress("gistemp/mean:12/plot/wti", catalogue).notices);
  });

  it("is WTI2 if the address has nothing in it, and nothing at all if it says so", () => {
    for (const path of ["/plot/", "/plot"]) expect(datasets(open(path).graph), path).toEqual(["wti2"]);
    expect(open("/plot/none").graph.nodes.map((n) => n.type)).toEqual(["graph"]);
  });

  it("is the document that the browser kept, just as it was, with the address's notices", () => {
    const { graph } = open("/plot/hadcrut4gl/mean:12");
    const moved = { ...graph, nodes: graph.nodes.map((n) => ({ ...n, position: { x: n.position.x + 5, y: 300 } })) };
    // The browser gives back a copy
    const opened = open("/plot/hadcrut4gl/mean:12", structuredClone(toDocument(moved)));
    expect(opened.graph).toEqual(moved);
    expect(opened.notices).toHaveLength(1);
  });

  it("is what the address says if what was kept makes no sense", () => {
    const { graph } = open("/plot/gistemp");
    const noGraph = toDocument({ nodes: graph.nodes.filter((n) => n.type !== "graph"), edges: [] });
    const twoGraphs = toDocument({ nodes: [...graph.nodes, { ...graph.nodes.at(-1)!, id: "other" }], edges: graph.edges });
    expect(readDocument(twoGraphs).nodes).toHaveLength(3);
    for (const saved of [undefined, null, 5, "x", {}, { entities: 5 }, { entities: {} }, noGraph, twoGraphs]) {
      expect(open("/plot/gistemp", saved).graph, JSON.stringify(saved)).toEqual(graph);
    }
  });
});
