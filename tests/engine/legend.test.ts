import { describe, expect, it } from "vitest";
import type { Graph, Params } from "../../src/engine";
import { createEngine, legend } from "../../src/engine";
import { dataset, monthly, run } from "./helpers";

const gistemp = dataset(Array.from({ length: 480 }, (_, i) => (i * 0.192) / 120), monthly(1979), { name: "GISTEMP", valueUnit: "°C" });

const after = (...steps: [string, Params?][]) =>
  legend(steps.reduce((d, [type, params]) => run(type, [d], params).outputs[0]!, gistemp));

describe("legend", () => {
  it.each([
    [[], "GISTEMP"],
    [[["from", { time: "1980" }], ["mean", { samples: 12 }]], "GISTEMP · from 1980 · mean 12"],
    [[["from", { time: "1980" }], ["to", { time: "2010" }]], "GISTEMP · from 1980 · to 2010"],
    [[["to", { time: "2010" }], ["last", { samples: 120 }]], "GISTEMP · to 2010 · last 120"],
    [[["from", {}], ["to", { time: "" }], ["every", { samples: 12 }]], "GISTEMP · every 12"],
    [[["scale", { factor: 0.5 }], ["offset", { amount: -0.3 }]], "GISTEMP · × 0.5 · −0.3"],
    [[["offset", { amount: 0.3 }], ["detrend", { amount: 0.7 }]], "GISTEMP · +0.3 · detrend 0.7"],
    [[["baseline", { from: "1981", to: "2011" }]], "GISTEMP · baseline 1981 to 2011"],
    [[["baseline"]], "GISTEMP · baseline"],
    [[["normalise"], ["derivative"], ["integral"]], "GISTEMP · normalised · derivative · integral"],
    [[["isolate", { samples: 60 }], ["compress", { samples: 12 }]], "GISTEMP · isolate 60 · compress 12"],
    [[["trend"]], "GISTEMP · trend +0.192 °C/decade"],
    [[["scale", { factor: -1 }], ["normalise"], ["trend"]], "GISTEMP · × −1 · normalised · trend −0.251 per decade"],
    [[["window"], ["fourier"], ["high-pass", { harmonic: 2 }], ["low-pass", { harmonic: 5 }], ["magnitude"]], "GISTEMP · window · Fourier · high-pass 2 · low-pass 5 · magnitude"],
  ] as [[string, Params?][], string][])("%#: %s", (steps, text) => expect(after(...steps)).toBe(text));

  it("names an average after its parts", () => {
    const rss = { ...gistemp, name: "RSS" };
    expect(legend(run("average", [gistemp, rss]).outputs[0]!)).toBe("Average of GISTEMP, RSS");
  });

  it("copes with a step from a module it doesn't know", () => {
    expect(legend({ ...gistemp, history: [{ module: "flux", params: {} }] })).toBe("GISTEMP · flux");
  });
});

describe("the real modules together", () => {
  it("applies one Mean to two datasets, and draws both", () => {
    const engine = createEngine({ dataset: (id) => (id === "gistemp" ? gistemp : id === "rss" ? { ...gistemp, name: "RSS" } : "unknown") });
    const edge = (source: string, target: string, order: number) => ({ id: source + target, source, target, order });
    const results = engine.evaluate({
      nodes: [
        { id: "a", type: "dataset", params: { id: "gistemp" } },
        { id: "b", type: "dataset", params: { id: "rss" } },
        { id: "m", type: "mean", params: { samples: 12 } },
        { id: "g", type: "graph", params: {} },
      ],
      edges: [edge("a", "m", 0), edge("b", "m", 1), edge("m", "g", 0)],
    });
    expect(results.get("g")!.outputs.map((d) => legend(d))).toEqual(["GISTEMP · mean 12", "RSS · mean 12"]);
  });

  it("doesn't work everything out again after a test signal", () => {
    const engine = createEngine({ dataset: () => "unknown" });
    const graph = (cycles: number): Graph => ({
      nodes: [
        { id: "s", type: "test-signal", params: { shape: "noise", cycles } },
        { id: "f", type: "fourier", params: {} },
        { id: "g", type: "graph", params: {} },
      ],
      edges: [{ id: "1", source: "s", target: "f", order: 0 }, { id: "2", source: "f", target: "g", order: 0 }],
    });
    const before = engine.evaluate(graph(1));
    const after = engine.evaluate(graph(1));
    for (const id of ["s", "f", "g"]) expect(after.get(id)).toBe(before.get(id));
    expect(engine.evaluate(graph(2)).get("s")).not.toBe(before.get("s"));
  });
});
