import { describe, expect, it } from "vitest";
import type { ModuleDefinition, Params } from "../../src/engine";
import { modules } from "../../src/engine";
import { runModule } from "../../src/engine/run";
import { sink, source, through } from "../../src/engine/modules/helpers";
import { dataset, gap, list, monthly, noData } from "./helpers";

const spectrum = dataset([1, 2, 2], { kind: "frequency", start: 0, step: 1, total: 3, time: monthly(2000) as never }, {
  imag: Float64Array.from([0, 1, -1]),
});

function fake(more: Partial<ModuleDefinition> = {}): ModuleDefinition {
  return {
    type: "fake",
    name: "Fake",
    group: "Test",
    description: "",
    ports: through,
    params: [],
    label: () => "fake",
    run: (inputs) => ({ outputs: inputs, issues: [] }),
    ...more,
  };
}

const params: ModuleDefinition["params"] = [
  { name: "size", label: "Size", type: "integer", default: 3, min: 1, description: "" },
  { name: "amount", label: "Amount", type: "number", default: 0.5, description: "" },
  { name: "shape", label: "Shape", type: "enum", default: "round", options: ["round", "flat"], description: "" },
];

describe("runModule", () => {
  it("fills in missing params and records the step", () => {
    let seen: Params | undefined;
    const module = fake({ params, run: (inputs, p) => ((seen = p), { outputs: inputs, issues: [], info: [{ found: 7 }] }) });
    const input = dataset([1]);
    const { outputs } = runModule(module, [input], { size: 5 }, noData);
    expect(seen).toEqual({ size: 5, amount: 0.5, shape: "round" });
    expect(outputs[0]!.history).toEqual([{ module: "fake", params: seen, info: { found: 7 } }]);
    expect(input.history).toEqual([]);
  });

  it.each([
    [{ size: 0 }, /Size/],
    [{ size: 2.5 }, /Size/],
    [{ size: "12" }, /Size/],
    [{ amount: NaN }, /Amount/],
    [{ amount: Infinity }, /Amount/],
    [{ shape: "square" }, /Shape/],
  ])("refuses %o", (bad, message) => {
    const { outputs, issues } = runModule(fake({ params }), [dataset([1])], bad as Params, noData);
    expect(outputs).toEqual([]);
    expect(issues).toEqual([{ severity: "error", message: expect.stringMatching(message) }]);
  });

  it("keeps out the wrong domain and runs the rest", () => {
    const named = { ...spectrum, name: "Spectrum" };
    const time = runModule(fake({ domain: "time", complex: true }), [named, dataset([1])], {}, noData);
    expect(time.outputs.map((d) => d.name)).toEqual(["Test"]);
    expect(time.issues).toMatchObject([{ severity: "error", dataset: "Spectrum" }]);
    const frequency = runModule(fake({ domain: "frequency", complex: true }), [named, dataset([1])], {}, noData);
    expect(frequency.outputs.map((d) => d.name)).toEqual(["Spectrum"]);
    expect(frequency.issues).toMatchObject([{ severity: "error", dataset: "Test" }]);
  });

  it("gives only the real part to modules that can't handle more, with a warning", () => {
    const { outputs, issues } = runModule(fake(), [spectrum], {}, noData);
    expect(outputs[0]!.imag).toBeUndefined();
    expect(list(outputs[0]!.values)).toEqual([1, 2, 2]);
    expect(issues).toMatchObject([{ severity: "warning", message: expect.stringMatching(/Magnitude/) }]);
    expect(runModule(fake({ complex: true }), [spectrum], {}, noData).outputs[0]!.imag).toBe(spectrum.imag);
  });

  it("turns a crash into an issue", () => {
    const { outputs, issues } = runModule(fake({ run: () => { throw new Error("oops"); } }), [dataset([1])], {}, noData);
    expect(outputs).toEqual([]);
    expect(issues).toMatchObject([{ severity: "error", message: expect.stringMatching(/^Internal error: .*oops/) }]);
  });

  it("drops results with no samples, with a warning", () => {
    const module = fake({ run: () => ({ outputs: [dataset([]), dataset([1])], issues: [], info: [{ n: 0 }, { n: 1 }] }) });
    const { outputs, issues } = runModule(module, [dataset([1])], {}, noData);
    expect(outputs).toHaveLength(1);
    expect(outputs[0]!.history[0]!.info).toEqual({ n: 1 });
    expect(issues).toMatchObject([{ severity: "warning", dataset: "Test" }]);
  });

  it("records no step for sources and outputs", () => {
    const input = dataset([1]);
    expect(runModule(fake({ ports: sink }), [input], {}, noData).outputs[0]!.history).toEqual([]);
    expect(runModule(fake({ ports: source, run: () => ({ outputs: [input], issues: [] }) }), [], {}, noData).outputs[0]!.history).toEqual([]);
  });
});

describe("every module", () => {
  const context = { dataset: () => dataset([1, 2, 3]) };
  const inputs = {
    nothing: [],
    "an empty dataset": [dataset([])],
    "one sample": [dataset([1])],
    "all gaps": [dataset([gap, gap, gap, gap])],
    "all the same": [dataset(Array(40).fill(2))],
    "both domains": [spectrum, dataset([1, 2, 3, 4])],
  };

  for (const module of modules) {
    for (const [name, given] of Object.entries(inputs)) {
      it(`${module.type} copes with ${name}`, () => {
        const before = given.map((d) => list(d.values));
        const { outputs, issues } = runModule(module, given, {}, context);
        expect(issues.map((i) => i.message).filter((m) => m.startsWith("Internal error"))).toEqual([]);
        for (const d of outputs) {
          expect(d.values.length).toBeGreaterThan(0);
          expect([...d.values].some((v) => Math.abs(v) === Infinity)).toBe(false);
        }
        expect(given.map((d) => list(d.values))).toEqual(before);
      });
    }
  }

  it("has a unique type and described params", () => {
    expect(new Set(modules.map((m) => m.type)).size).toBe(modules.length);
    for (const m of modules) for (const p of [m, ...m.params]) expect(p.description).toMatch(/\.$/);
  });
});
