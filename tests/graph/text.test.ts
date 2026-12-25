import { describe, expect, it } from "vitest";
import type { Params } from "../../src/engine";
import type { Catalogue } from "../../src/model/catalogue";
import { nodeText } from "../../src/graph/text";

const catalogue = { datasets: [{ id: "gistemp", name: "GISTEMP" }], unsupported: [] } as unknown as Catalogue;
const text = (type: string, params: Params = {}) => {
  const { title, detail } = nodeText({ id: "x", type, params }, catalogue);
  return `${title}/${detail}`;
};

describe("what a node says", () => {
  it("is the name of its module and its settings", () => {
    expect(text("mean", { samples: 60 })).toBe("Mean/60");
    expect(text("offset", { amount: -0.42 })).toBe("Offset/−0.42");
    expect(text("scale", { factor: 0.5 })).toBe("Scale/× 0.5");
    expect(text("low-pass", { harmonic: 25 })).toBe("Low-pass/25");
    expect(text("range", { from: "1979", to: "" })).toBe("Range/from 1979");
    expect(text("baseline", { from: "1981", to: "2011" })).toBe("Baseline/1981 to 2011");
    expect(text("test-signal", { shape: "sine", cycles: 10 })).toBe("Test signal/sine, 10");
    expect(text("test-signal", { shape: "noise", cycles: 10 })).toBe("Test signal/noise");
  });

  it("is the name of a dataset, or its id if we have no such thing", () => {
    expect(text("dataset", { id: "gistemp" })).toBe("GISTEMP/Dataset");
    expect(text("dataset", { id: "gone" })).toBe("gone/Dataset");
  });

  it("has no more to say if there are no settings", () => {
    for (const [type, name] of [["derivative", "Derivative"], ["fourier", "Fourier"], ["trend", "Linear trend"], ["graph", "Graph"]] as const) {
      expect(text(type)).toBe(`${name}/`);
    }
    expect(text("range", { from: "", to: "" })).toBe("Range/");
  });

  it("uses the defaults for settings that are missing", () => {
    expect(text("mean")).toBe("Mean/12");
  });

  it("copes with a module we don't know", () => {
    expect(text("resample", { every: 5 })).toBe("resample/");
  });
});
