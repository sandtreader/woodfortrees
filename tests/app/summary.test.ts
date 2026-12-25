import { describe, expect, it } from "vitest";
import type { Dataset, Graph, Issue, NodeResult } from "../../src/engine";
import { creditsFor, sourcesOf, summarise } from "../../src/app/summary";
import type { Catalogue } from "../../src/model/catalogue";
import { series } from "../chart/helpers";

const graph: Graph = {
  nodes: ["a", "b", "loose", "g"].map((id) => ({ id, type: id === "g" ? "graph" : "mean", params: {} })),
  edges: [
    { id: "a-b", source: "a", target: "b", order: 0 },
    { id: "b-g", source: "b", target: "g", order: 0 },
  ],
};
const issue = (message: string, extra: Partial<Issue> = {}): Issue => ({ severity: "error", message, ...extra });
const results = (issues: Record<string, Issue[]>, outputs: Dataset[] = []) =>
  new Map<string, NodeResult>(graph.nodes.map(({ id }) => [id, { outputs: id === "g" ? outputs : [], issues: issues[id] ?? [] }]));

describe("what there is to show", () => {
  it("is what reaches the Graph, as the same array while nothing changes", () => {
    const outputs = [series([1]), series([2])];
    expect(summarise(graph, results({}, outputs)).datasets).toBe(outputs);
    expect(summarise({ nodes: [], edges: [] }, new Map()).datasets).toEqual([]);
  });

  it("includes problems anywhere on the way, once each, with the dataset's name", () => {
    const { problems } = summarise(graph, results({ a: [issue("Bad.")], b: [issue("Bad."), issue("Odd.", { severity: "warning", dataset: "RSS" })] }));
    expect(problems).toEqual(["Bad.", "RSS: Odd."]);
  });

  it("leaves out nodes that the Graph doesn't depend on", () => {
    const { problems, loading } = summarise(graph, results({ loose: [issue("Bad."), issue("Wait.", { severity: "pending" })] }));
    expect([problems, loading]).toEqual([[], false]);
  });

  it("leaves out what a wire that is off would bring", () => {
    const off = { ...graph, edges: graph.edges.map((e) => (e.id === "b-g" ? { ...e, disabled: true } : e)) };
    expect(summarise(off, results({ a: [issue("Bad.")] })).problems).toEqual([]);
  });

  it("is still loading while anything on the way is", () => {
    const { problems, loading } = summarise(graph, results({ a: [issue("Wait.", { severity: "pending" })] }));
    expect([problems, loading]).toEqual([[], true]);
  });

  it("copes with a loop", () => {
    const loop = { ...graph, edges: [...graph.edges, { id: "b-a", source: "b", target: "a", order: 0 }] };
    expect(summarise(loop, results({ a: [issue("Loop.")] })).problems).toEqual(["Loop."]);
  });
});

describe("who to credit", () => {
  const entry = (id: string, provider: string, extra: object = {}) => ({ id, provider, ...extra });
  const catalogue = {
    datasets: [entry("gistemp", "NASA"), entry("gistemp-dts", "NASA"), entry("rss", "RSS"), entry("mix", "Us", { sources: ["gistemp", "rss"] })],
    unsupported: [],
  } as unknown as Catalogue;
  const credits = (...ids: string[]) => {
    const nodes = [...ids.map((id) => ({ id, type: "dataset", params: { id } })), { id: "g", type: "graph", params: {} }];
    // The last isn't wired in
    const edges = ids.slice(0, -1).map((id, order) => ({ id: `${id}-g`, source: id, target: "g", order }));
    return creditsFor({ nodes, edges }, catalogue).map((e) => e.provider);
  };

  it("is each provider of what is drawn, once", () => {
    expect(credits("gistemp", "gistemp-dts", "rss")).toEqual(["NASA"]);
    expect(credits("gistemp", "rss", "gistemp")).toEqual(["NASA", "RSS"]);
    expect(credits("rss")).toEqual([]);
  });

  it("has every dataset once, for those who want them all", () => {
    const nodes = ["mix", "gistemp-dts", "gistemp"].map((id) => ({ id, type: "dataset", params: { id } }));
    const edges = nodes.map(({ id }, order) => ({ id: `${id}-g`, source: id, target: "g", order }));
    const graph = { nodes: [...nodes, { id: "g", type: "graph", params: {} }], edges };
    expect(sourcesOf(graph, catalogue).map((e) => e.id)).toEqual(["gistemp", "rss", "gistemp-dts"]);
  });

  it("is the providers of an average's sources, and nobody for one we don't know", () => {
    expect(credits("mix", "gistemp")).toEqual(["NASA", "RSS"]);
    expect(credits("what", "gistemp")).toEqual([]);
  });
});
