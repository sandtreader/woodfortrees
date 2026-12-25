import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Catalogue } from "../../src/model/catalogue";
import { readDocument, type PlacedGraph } from "../../src/model/document";
import { arrange, NODE, SPACING } from "../../src/model/layout";
import { readAddress } from "../../src/model/read-address";
import { make, overlaps } from "./helpers";

const place = (wires: string) => arrange(readDocument(make(wires)));
const at = ({ nodes }: PlacedGraph, id: string) => nodes.find((n) => n.id === id)!.position;

function expectNeat(graph: PlacedGraph) {
  expect(overlaps(graph.nodes)).toEqual([]);
  for (const e of graph.edges) expect(at(graph, e.target).x - at(graph, e.source).x, e.id).toBeGreaterThan(NODE.width);
}

describe("where the nodes go", () => {
  it("is a straight line for one curve", () => {
    const graph = place("d>m m>o o>g");
    expectNeat(graph);
    expect(graph.nodes.map((n) => n.position)).toEqual([0, 1, 2, 3].map((n) => ({ x: n * SPACING.x, y: 0 })));
  });

  it("has the sources on the left, the Graph on the right, and the curves in order", () => {
    const graph = place("d1>g d2>m m>o o>g d3>m2 m2>g");
    expectNeat(graph);
    const [d1, d2, d3, g] = ["d1", "d2", "d3", "g"].map((id) => at(graph, id)) as [Pt, Pt, Pt, Pt];
    expect([d1.x, d2.x, d3.x]).toEqual([0, 0, 0]);
    expect(d1.y).toBeLessThan(d2.y);
    expect(d2.y).toBeLessThan(d3.y);
    expect(g.x).toBe(Math.max(...graph.nodes.map((n) => n.position.x)));
    expect(at(graph, "m").y).toBe(d2.y);
  });

  it("has a short curve's steps next to the Graph, so that no wire has to go behind another curve's", () => {
    const graph = place("d1>m1 m1>o1 o1>g d2>m2 m2>g");
    expectNeat(graph);
    expect(at(graph, "m2").x).toBe(at(graph, "o1").x);
    expect(at(graph, "m1").x).toBe(SPACING.x);
    expect(at(graph, "d2")).toEqual({ x: 0, y: at(graph, "m2").y });
  });

  it("goes by the wires' order, not the nodes'", () => {
    const graph = place("d1>g d2>g");
    graph.edges[0]!.order = 5;
    const swapped = arrange(graph);
    expect(at(swapped, "d2").y).toBeLessThan(at(swapped, "d1").y);
  });

  it("copes with wires that part and meet again", () => {
    expectNeat(place("d>m1 d>m2 d>o m1>o m2>g o>g d>g"));
  });

  it("copes with nodes that go nowhere, and with loops", () => {
    const loose = place("d1>g d2 m d3>o");
    expect(loose.nodes).toHaveLength(6);
    expectNeat(loose);
    expect(overlaps(place("m1>m2 m2>m1 m1>g").nodes)).toEqual([]);
    expect(arrange({ nodes: [], edges: [] })).toEqual({ nodes: [], edges: [] });
  });

  it("is neat for every old link", () => {
    const { families, datasets, unsupported } = JSON.parse(readFileSync("fetch/sources.json", "utf8"));
    const catalogue = { datasets: datasets.map((d: { family: string }) => ({ ...families[d.family], ...d, status: "live" })), unsupported } as Catalogue;
    const links = readFileSync("tests/model/old-links.txt", "utf8").split("\n").filter((l) => l && !l.startsWith("#"));
    expect(links.length).toBeGreaterThan(60);
    for (const link of links) expectNeat(arrange(readAddress(link, catalogue).graph));
  });
});

type Pt = { x: number; y: number };
