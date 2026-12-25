import { beforeEach, describe, expect, it } from "vitest";
import type { Dataset, Graph, GraphEdge, GraphNode, ModuleDefinition, RunContext } from "../../src/engine";
import { createEngine } from "../../src/engine";
import { sink, source, through } from "../../src/engine/modules/helpers";
import { dataset, monthly } from "./helpers";

// Small made-up modules, which count how often each runs.
let runs: string[] = [];
let library: Record<string, Dataset | "loading">;
const context: RunContext = { dataset: (id) => library[id] ?? "unknown" };

const base = { group: "Test", description: "", label: () => "" };
const tag = { name: "tag", label: "Tag", type: "dataset" as const, default: "", description: "" };
const modules: ModuleDefinition[] = [
  {
    ...base, type: "source", name: "Source", ports: source, params: [{ ...tag, name: "id" }],
    run(_, { id }, ctx) {
      runs.push(`source ${id}`);
      const d = ctx.dataset(String(id));
      return typeof d === "string" ? { outputs: [], issues: [{ severity: d === "loading" ? "pending" : "error", message: d }] } : { outputs: [d], issues: [] };
    },
  },
  {
    ...base, type: "step", name: "Step", ports: through, params: [tag],
    run(inputs, params) {
      runs.push(`step ${params.tag}`);
      return { outputs: inputs.map((d) => ({ ...d, name: `${d.name}${params.tag}` })), issues: [] };
    },
  },
  { ...base, type: "graph", name: "Graph", ports: sink, params: [], run: (inputs) => (runs.push("graph"), { outputs: inputs, issues: [] }) },
];

const node = (id: string, type: string, params = {}): GraphNode => ({ id, type, params });
/** "a>b" pairs, in order. */
const wires = (...pairs: string[]): GraphEdge[] =>
  pairs.map((pair, order) => ({ id: pair, source: pair.split(">")[0]!, target: pair.split(">")[1]!, order }));

const twoSources = (): Graph => ({
  nodes: [node("a", "source", { id: "A" }), node("b", "source", { id: "B" }), node("s", "step", { tag: "1" }), node("t", "step", { tag: "2" }), node("g", "graph")],
  edges: wires("a>s", "b>t", "s>g", "t>g"),
});

beforeEach(() => {
  runs = [];
  library = { A: dataset([1], monthly(2000), { name: "A" }), B: dataset([2], monthly(2000), { name: "B" }) };
});

describe("evaluate", () => {
  const start = () => createEngine(context, modules);
  const names = (result: { outputs: Dataset[] } | undefined) => result?.outputs.map((d) => d.name);

  it("runs a graph back from its Graph node", () => {
    const results = start().evaluate(twoSources());
    expect(names(results.get("g"))).toEqual(["A1", "B2"]);
    expect(names(results.get("s"))).toEqual(["A1"]);
  });

  it("combines several wires into one input, in the order of the edges", () => {
    const graph = twoSources();
    graph.edges.push({ id: "b>s", source: "b", target: "s", order: 5 });
    expect(names(start().evaluate(graph).get("g"))).toEqual(["A1", "B1", "B2"]);
    graph.edges.find((e) => e.id === "a>s")!.order = 9;
    expect(names(start().evaluate(graph).get("g"))).toEqual(["B1", "A1", "B2"]);
  });

  it("runs a shared node once", () => {
    const graph = { nodes: [node("a", "source", { id: "A" }), node("s", "step", { tag: "1" }), node("t", "step", { tag: "2" }), node("g", "graph")], edges: wires("a>s", "a>t", "s>g", "t>g") };
    expect(names(start().evaluate(graph).get("g"))).toEqual(["A1", "A2"]);
    expect(runs.filter((r) => r === "source A")).toHaveLength(1);
  });

  it("ignores disabled edges, edges to nowhere, and nodes the graph doesn't need", () => {
    const graph = twoSources();
    graph.nodes.push(node("spare", "step", { tag: "9" }));
    graph.edges[1]!.disabled = true;
    graph.edges.push(...wires("gone>s", "s>gone"));
    const results = start().evaluate(graph);
    expect(names(results.get("g"))).toEqual(["A1"]);
    expect(results.has("spare")).toBe(false);
    expect(runs).not.toContain("step 9");
  });

  it("can be asked for other nodes", () => {
    const results = start().evaluate(twoSources(), ["s"]);
    expect([...results.keys()].sort()).toEqual(["a", "s"]);
    expect(start().evaluate(twoSources(), ["nowhere"]).size).toBe(0);
  });

  it("runs nothing again, and returns the same results, when nothing has changed", () => {
    const engine = start();
    const before = engine.evaluate(twoSources());
    runs = [];
    const after = engine.evaluate(twoSources()); // a new graph object, equal to the last
    expect(runs.filter((r) => !r.startsWith("source"))).toEqual([]);
    for (const [id, result] of before) expect(after.get(id)).toBe(result);
  });

  it("runs only what a change affects", () => {
    const engine = start();
    const before = engine.evaluate(twoSources());
    runs = [];
    const graph = twoSources();
    graph.nodes[2]!.params = { tag: "x" };
    const after = engine.evaluate(graph);
    expect(names(after.get("g"))).toEqual(["Ax", "B2"]);
    expect(runs.filter((r) => !r.startsWith("source"))).toEqual(["step x", "graph"]);
    expect(after.get("t")).toBe(before.get("t"));
  });

  it("notices rewiring and reordering", () => {
    const engine = start();
    engine.evaluate(twoSources());
    const graph = twoSources();
    graph.edges[2]!.order = 9;
    expect(names(engine.evaluate(graph).get("g"))).toEqual(["B2", "A1"]);
    graph.edges = wires("a>s", "s>g");
    expect(names(engine.evaluate(graph).get("g"))).toEqual(["A1"]);
  });

  it("picks up a dataset once it arrives, and again if it is replaced", () => {
    const engine = start();
    const b = library.B!;
    library.B = "loading";
    const waiting = engine.evaluate(twoSources());
    expect(names(waiting.get("g"))).toEqual(["A1"]);
    expect(waiting.get("b")!.issues).toMatchObject([{ severity: "pending" }]);
    library.B = b;
    expect(names(engine.evaluate(twoSources()).get("g"))).toEqual(["A1", "B2"]);
    library.B = dataset([3], monthly(2000), { name: "New" });
    expect(names(engine.evaluate(twoSources()).get("g"))).toEqual(["A1", "New2"]);
  });

  it("reports an unknown module and carries on", () => {
    const graph = twoSources();
    graph.nodes[2]!.type = "flux";
    const results = start().evaluate(graph);
    expect(results.get("s")).toMatchObject({ outputs: [], issues: [{ severity: "error", message: expect.stringContaining("flux") }] });
    expect(names(results.get("g"))).toEqual(["B2"]);
  });

  it("reports a loop, even to itself, and carries on", () => {
    const graph = twoSources();
    graph.nodes.push(node("u", "step", { tag: "3" }));
    graph.edges.push(...wires("s>u", "u>s"));
    const results = start().evaluate(graph);
    expect(results.get("s")!.issues).toMatchObject([{ severity: "error", message: expect.stringMatching(/loop/i) }]);
    expect(results.get("u")!.issues).toMatchObject([{ severity: "error", message: expect.stringMatching(/loop/i) }]);
    expect(names(results.get("g"))).toEqual(["B2"]);

    const self = twoSources();
    self.edges.push(...wires("t>t"));
    expect(names(start().evaluate(self).get("g"))).toEqual(["A1"]);
  });

  it("copes with a very long chain", () => {
    const count = 5000;
    const nodes = [node("n0", "source", { id: "A" }), ...Array.from({ length: count }, (_, i) => node(`n${i + 1}`, "step", { tag: "" })), node("g", "graph")];
    const edges = wires(...Array.from({ length: count }, (_, i) => `n${i}>n${i + 1}`), `n${count}>g`);
    expect(names(start().evaluate({ nodes, edges }).get("g"))).toEqual(["A"]);
  });

  it("forgets nodes that have gone", () => {
    const engine = start();
    const before = engine.evaluate(twoSources());
    engine.evaluate({ nodes: [], edges: [] });
    expect(engine.evaluate(twoSources()).get("s")).not.toBe(before.get("s"));
  });
});

// A link can come from anyone, and mustn't be able to fill the memory
describe("too much to work out", () => {
  const start = () => createEngine(context, modules);

  it("is more than 100 curves into a node, as wires that part and meet again double them each time", () => {
    const nodes = [node("a", "source", { id: "A" }), node("b", "source", { id: "B" }), node("g", "graph")];
    const pairs = ["b>g"];
    let before = ["a"];
    for (let i = 1; i <= 40; i++) {
      const now = [`s${i}`, `t${i}`];
      nodes.push(...now.map((id) => node(id, "step", { tag: "" })));
      pairs.push(...before.flatMap((from) => now.map((to) => `${from}>${to}`)));
      before = now;
    }
    const results = start().evaluate({ nodes, edges: wires(...pairs, "s40>g") });
    // One curve goes into the first pair, two into the second, and so 64 into the seventh
    expect(results.get("s7")!.outputs).toHaveLength(64);
    expect(results.get("s8")).toEqual({
      outputs: [], issues: [{ severity: "error", message: "This is given more than 100 curves, so take away some of its wires." }],
    });
    expect(results.get("g")!.outputs.map((d) => d.name)).toEqual(["B"]);
  });

  it("allows 100", () => {
    const steps = Array.from({ length: 100 }, (_, i) => `s${i}`);
    const nodes = [node("a", "source", { id: "A" }), node("g", "graph"), ...steps.map((id) => node(id, "step", { tag: id }))];
    const graph = { nodes, edges: wires(...steps.flatMap((id) => [`a>${id}`, `${id}>g`])) };
    expect(start().evaluate(graph).get("g")).toMatchObject({ outputs: { length: 100 }, issues: [] });
  });

  it("is more than 20 million samples in the whole graph", () => {
    library.A = dataset(new Array(1_000_000).fill(1), monthly(0), { name: "A" });
    const steps = Array.from({ length: 30 }, (_, i) => `s${i}`);
    const graph = {
      nodes: [node("a", "source", { id: "A" }), ...steps.map((id) => node(id, "step", { tag: "" })), node("g", "graph")],
      edges: wires(...steps.map((id, i) => `${i ? `s${i - 1}` : "a"}>${id}`), "s29>g"),
    };
    const engine = start();
    const results = engine.evaluate(graph);
    const failed = steps.filter((id) => results.get(id)!.issues.length);
    // The source has the first million
    expect(failed).toEqual(["s19"]);
    expect(results.get("s19")).toEqual({
      outputs: [], issues: [{ severity: "error", message: "This graph has too much data in it, so take away some of its nodes." }],
    });

    // What is remembered counts too, so it is the same again, and it works once there is less
    expect(engine.evaluate(graph).get("s19")).toBe(results.get("s19"));
    const shorter = { ...graph, edges: [...graph.edges.filter((e) => e.source !== "s9"), ...wires("s9>g")] };
    expect(engine.evaluate(shorter).get("g")!.outputs).toHaveLength(1);
  });
});
