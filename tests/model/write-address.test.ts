import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createEngine, legend, modules, monthIndex, type Dataset, type Params } from "../../src/engine";
import { readDocument, type PlacedGraph, type PlacedNode } from "../../src/model/document";
import { arrange } from "../../src/model/layout";
import { readAddress } from "../../src/model/read-address";
import { writeAddress } from "../../src/model/write-address";
import { catalogue, describeGraph, make } from "./helpers";

const read = (path: string) => arrange(readAddress(path, catalogue).graph);
const position = { x: 0, y: 0 };

describe("the address for a graph", () => {
  it("is just what the old site would have had, if it can be", () => {
    for (const path of [
      "gistemp",
      "gistemp/from:1979/mean:12/plot/rss/mean:12",
      "esrl-co2/window/fourier/magnitude/from:2/to:100",
      "gistemp/to:2011/mean:12/plot/gistemp/to:2011/trend/plot/sine:10",
    ]) expect(writeAddress(read(path))).toBe(path);
  });

  it("says the same in one way only", () => {
    const cases = {
      "/rss//mean:12.9/": "rss/mean:12",
      "rss/range:1981:2011": "rss/from:1981/to:2011",
      "rss/from:1981/as:x/to:2011": "rss/from:1981/to:2011",
      "rss/from:/to": "rss/from/to",
      "rss/baseline:1981:": "rss/baseline:1981",
      "rss/baseline::": "rss/baseline",
      "rss/as:x/mean:12": "rss/mean:12",
      "rss/mean:12/as:x/plot/x/trend": "rss/mean:12/trend",
      "rss,uah/as:x/plot/x/average": "rss,uah6.1/average",
      "rss,uah": "rss/plot/uah6.1",
      "sine/plot/noise:5": "sine:1/plot/noise",
      "": "none",
    };
    for (const [path, wanted] of Object.entries(cases)) expect(writeAddress(read(path)), path).toBe(wanted);
  });

  it("wires sources together with commas, and gives names to steps that are", () => {
    for (const path of [
      "hadcrut5gl,gistemp,rss/baseline:1981:2011/average/mean:12",
      "gistemp,sine:10/average/plot/gistemp,sine:10/average/trend",
      "gistemp/from:1979/as:a/plot/rss/offset:-0.14/as:b/plot/a,b/average",
      "gistemp/mean:12/as:a/plot/rss,a/average/plot/gistemp/trend",
    ]) expect(writeAddress(read(path))).toBe(path);
  });

  it("shows wires that are off", () => {
    for (const path of ["gistemp,~rss/average", "~gistemp/mean:12", "~gistemp/plot/rss", "gistemp/mean:12/as:a/plot/~a/plot/~a/trend"]) {
      expect(writeAddress(read(path))).toBe(path);
    }
  });

  it("has nodes that aren't wired in", () => {
    for (const path of ["rss/as:a/plot/gistemp", "rss/mean:12/as:a/plot/gistemp", "none/mean:12/as:a/plot/gistemp", "none/mean:12/as:a/plot/a/trend"]) {
      expect(writeAddress(read(path))).toBe(path);
    }
    // One that is the same as another is still there next time
    expect(writeAddress(read("rss/as:a/plot/rss"))).toBe("rss/as:a/plot/rss");
  });

  it("keeps two nodes that are the same only if the chart needs both", () => {
    expect(writeAddress(readDocument(make("d1>m1 m1>g d2>m2 m2>g")))).toBe("wti2/mean:12/as:a/plot/wti2/mean:12/plot/a");
    expect(writeAddress(readDocument(make("d1>m d2>m m>g")))).toBe("wti2/as:a/plot/wti2,a/mean:12");
    expect(writeAddress(readDocument(make("d1>m m>g d2>o o>g")))).toBe("wti2/mean:12/plot/wti2/offset:0");
  });

  it("goes on to other names after z", () => {
    const wires = Array.from({ length: 30 }, (_, i) => `d${i}>m${i} m${i}>g`).join(" ");
    const { curves, count } = describeGraph(read(writeAddress(readDocument(make(wires)))));
    expect(curves).toHaveLength(30);
    expect(count).toBe(31);
  });

  it("copes with a graph that couldn't have been made here", () => {
    const loop = readDocument(make("d>m m>o o>m o>g"));
    expect(describeGraph(read(writeAddress(loop))).curves).toHaveLength(1);
    const odd = make("d>m m>g");
    odd.entities.m!.props.type = "wobble";
    expect(() => writeAddress(readDocument(odd))).not.toThrow();
  });

  it("has only characters that are safe in one", () => {
    const path = "gistemp,~rss/scale:1e%2B21/offset:-1e-7/baseline:2026-12-25T0930:2026-12-25T093005.250Z/as:a/plot/a/plot/a/trend";
    expect(writeAddress(read(path))).toMatch(/^[A-Za-z0-9/:.,~+-]*$/);
    expect(describeGraph(read(writeAddress(read(path))))).toEqual(describeGraph(read(path)));
  });
});

describe("a step's place in an address", () => {
  // These are in links that people have. Never change them: if one fails, it is the code that is wrong.
  const steps: Record<string, [Params, string]> = {
    from: [{ time: "1979-06" }, "from:1979-06"],
    to: [{ time: "2011" }, "to:2011"],
    last: [{ samples: 24 }, "last:24"],
    every: [{ samples: 6 }, "every:6"],
    scale: [{ factor: 0.2 }, "scale:0.2"],
    offset: [{ amount: -0.42 }, "offset:-0.42"],
    baseline: [{ from: "1981", to: "2011" }, "baseline:1981:2011"],
    normalise: [{}, "normalise"],
    detrend: [{ amount: 1.5 }, "detrend:1.5"],
    derivative: [{}, "derivative"],
    integral: [{}, "integral"],
    log: [{}, "log"],
    mean: [{ samples: 12 }, "mean:12"],
    isolate: [{ samples: 60 }, "isolate:60"],
    compress: [{ samples: 12 }, "compress:12"],
    average: [{}, "average"],
    trend: [{}, "trend"],
    fourier: [{}, "fourier"],
    "inverse-fourier": [{}, "inverse-fourier"],
    "low-pass": [{ harmonic: 30 }, "low-pass:30"],
    "high-pass": [{ harmonic: 2 }, "high-pass:2"],
    magnitude: [{}, "magnitude"],
    window: [{}, "window"],
  };

  /** The graph that takes RSS through one step. */
  const through = (type: string, params: Params): PlacedGraph => ({
    nodes: [{ id: "d", type: "dataset", params: { id: "rss" }, position }, { id: "s", type, params, position }, { id: "g", type: "graph", params: {}, position }],
    edges: [{ id: "d-s", source: "d", target: "s", order: 0 }, { id: "s-g", source: "s", target: "g", order: 0 }],
  });

  it.each(modules.filter((m) => m.ports.length === 2).map((m) => m.type))("%s", (type) => {
    const [params, text] = steps[type]!;
    expect(Object.keys(params)).toEqual(modules.find((m) => m.type === type)!.params.map((p) => p.name));
    expect(writeAddress(through(type, params))).toBe(`rss/${text}`);
    expect(read(`rss/${text}`).nodes.find((n) => n.type === type)!.params).toEqual(params);
  });

  it("has every value, even those that the graph leaves to the default", () => {
    expect(writeAddress(through("mean", {}))).toBe("rss/mean:12");
  });
});

describe("an address, read back", () => {
  const length = 60;
  const dataset = (id: string): Dataset => ({
    sourceId: id, name: id, history: [], axis: { kind: "calendar", start: monthIndex(2000), step: 1 },
    values: Float64Array.from({ length }, (_, i) => Math.sin(i / 7) * id.length + i / 100),
  });
  /** What is drawn, exactly. */
  const chart = (graph: PlacedGraph) => {
    const { outputs } = createEngine({ dataset }).evaluate(graph).get(graph.nodes.find((n) => n.type === "graph")!.id)!;
    return outputs.map((d) => [legend(d), ...d.values]);
  };
  const isLoose = (graph: PlacedGraph) => (n: PlacedNode) => n.type !== "graph" && !graph.edges.some((e) => e.source === n.id);

  it("is the same graph for each of the old site's links", () => {
    for (const link of readFileSync("tests/model/old-links.txt", "utf8").trim().split("\n")) {
      const graph = read(link.replace(/^plot\//, ""));
      const again = read(writeAddress(graph));
      expect(describeGraph(again), link).toEqual(describeGraph(graph));
      expect(again, link).toEqual(graph);
    }
  });

  it("draws the same chart, and has the same address, for any graph", () => {
    let seed = 1;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const pick = <T,>(items: T[]): T => items[random(items.length)]!;
    const kinds: [string, () => Params][] = [
      ["dataset", () => ({ id: pick(["rss", "gistemp", "uah6.1"]) })],
      ["dataset", () => ({ id: pick(["rss", "gistemp"]) })],
      ["test-signal", () => ({ shape: pick(["sine", "square"]), cycles: pick([1, 2.5]) })],
      ["mean", () => ({ samples: pick([3, 12]) })],
      ["offset", () => ({ amount: pick([0, -0.42]) })],
      ["from", () => ({ time: pick(["", "2001", "2001-06"]) })],
      ["to", () => ({ time: pick(["", "2004.5"]) })],
      ["baseline", () => ({ from: pick(["", "2001"]), to: pick(["", "2003"]) })],
      ["average", () => ({})],
      ["trend", () => ({})],
    ];
    for (let round = 0; round < 500; round++) {
      const nodes: PlacedNode[] = Array.from({ length: 1 + random(9) }, (_, i) => {
        const [type, params] = pick(kinds);
        return { id: `n${i}`, type, params: params(), position };
      });
      nodes.splice(random(nodes.length + 1), 0, { id: "end", type: "graph", params: {}, position });
      const steps = nodes.filter((n) => n.type !== "graph");
      const edges = nodes.filter((n) => !["dataset", "test-signal"].includes(n.type)).flatMap((target) => {
        // Only from nodes before it, so that there are no loops, and one wire at most from each
        const before = target.type === "graph" ? steps : steps.slice(0, steps.indexOf(target));
        const sources = new Set(Array.from({ length: random(4) }, () => before.length ? pick(before).id : "").filter(Boolean));
        return [...sources].map((source, order) => ({ id: `${source}-${target.id}`, source, target: target.id, order, ...(!random(5) && { disabled: true }) }));
      });
      const graph = { nodes, edges };
      const address = writeAddress(graph);
      const { graph: found, notices } = readAddress(address, catalogue);
      const again = arrange(found);
      expect(notices, address).toEqual([]);
      expect(chart(again), address).toEqual(chart(graph));
      expect(again.nodes.filter(isLoose(again)), address).toHaveLength(nodes.filter(isLoose(graph)).length);
      expect(writeAddress(again)).toBe(address);
    }
  });
});
