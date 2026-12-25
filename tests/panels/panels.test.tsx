import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createEngine, modules, monthIndex, type Dataset, type Params } from "../../src/engine";
import type { Catalogue } from "../../src/model/catalogue";
import { toDocument, type PlacedGraph } from "../../src/model/document";
import type { DocumentStore } from "../../src/model/store";
import { Inspector } from "../../src/panels/Inspector";
import { Palette } from "../../src/panels/Palette";

const entry = (id: string, name: string, extra: object = {}) => ({
  id, name, group: "Temperature", description: `All about ${name}.`, provider: "Some Institute", page: `https://example.org/${id}`,
  status: "live", start: "1979-01", end: "2026-11", ...extra,
});
const catalogue = {
  datasets: [
    entry("new", "New One"),
    entry("old", "Old One", { status: "retired", end: "2021-12", successor: "new", citation: "Smith 2009" }),
    entry("ice", "Ice", { group: "Sea ice" }),
  ],
  unsupported: [],
} as Catalogue;

const monthly = (name: string): Dataset => ({
  sourceId: name, name, axis: { kind: "calendar", start: monthIndex(2000), step: 1 }, values: new Float64Array(240), history: [],
});
const engine = () => createEngine({ dataset: (id) => (id === "gone" ? "unknown" : monthly(catalogue.datasets.find((d) => d.id === id)!.name)) });

/** The Inspector for the node "x", with datasets wired into it, and it into the Graph. */
function inspect(type: string, params: Params, inputs: string[] = []): string {
  const position = { x: 0, y: 0 };
  const graph: PlacedGraph = {
    nodes: [
      ...inputs.map((id) => ({ id: `in-${id}`, type: "dataset", params: { id }, position })),
      { id: "x", type, params, position },
    ],
    edges: inputs.map((id, order) => ({ id: `in-${id}-x`, source: `in-${id}`, target: "x", order })),
  };
  const results = engine().evaluate(graph, graph.nodes.map((n) => n.id));
  const store = { state: toDocument(graph) } as DocumentStore;
  return renderToStaticMarkup(<Inspector node={graph.nodes.at(-1)!} graph={graph} store={store} catalogue={catalogue} results={results} />);
}
const plainText = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");
const buttons = (html: string) => [...html.matchAll(/<button([^>]*)>(.*?)<\/button>/g)].map(([, attributes, inside]) => ({
  name: attributes!.match(/aria-label="([^"]*)"/)?.[1] ?? plainText(inside!).trim(),
  disabled: / disabled/.test(attributes!),
}));

describe("the palette", () => {
  const html = renderToStaticMarkup(<Palette onAdd={() => {}} onDrop={() => {}} />);

  it("has a button for every module but the Graph", () => {
    const wanted = modules.filter((m) => m.type !== "graph").map((m) => m.name);
    const names = buttons(html).map((b) => b.name);
    expect(names.filter((n) => modules.some((m) => m.name === n))).toEqual(wanted);
  });

  it("has them in groups", () => {
    for (const group of new Set(modules.filter((m) => m.type !== "graph").map((m) => m.group))) expect(plainText(html)).toContain(group);
  });
});

describe("the Inspector", () => {
  it("has the module's name, what it does, and its settings", () => {
    const html = inspect("offset", { amount: -0.42 }, ["new"]);
    expect(html).toMatch(/<h2[^>]*>Offset/);
    expect(plainText(html)).toContain("Adds the same amount to every sample.");
    expect(plainText(html)).toContain("Amount");
    expect(html).toContain('value="−0.42"');
  });

  it("says how long so many samples are", () => {
    expect(plainText(inspect("mean", { samples: 12 }, ["new"]))).toContain("= 1 year");
    expect(plainText(inspect("mean", { samples: 12 }))).not.toContain("=");
    expect(plainText(inspect("low-pass", { harmonic: 12 }, ["new"]))).not.toContain("= 1 year");
  });

  it("offers a choice of shapes, and of times in words", () => {
    expect(inspect("test-signal", { shape: "square", cycles: 1 })).toMatch(/<option[^>]*selected=""[^>]*>square/);
    expect(inspect("range", { from: "1979", to: "" }, ["new"])).toContain('value="1979"');
  });

  it("offers the datasets in groups, with those no longer updated last", () => {
    const html = inspect("dataset", { id: "ice" });
    expect([...html.matchAll(/<optgroup label="([^"]*)"/g)].map((m) => m[1])).toEqual(["Temperature", "Sea ice", "No longer updated"]);
    expect([...html.matchAll(/<option[^>]*value="([^"]*)"/g)].map((m) => m[1])).toEqual(["new", "ice", "old"]);
    expect(html).toMatch(/<option[^>]*selected=""[^>]*>Ice/);
  });

  it("says where a dataset comes from", () => {
    const html = inspect("dataset", { id: "new" });
    expect(plainText(html)).toContain("All about New One.");
    expect(html).toContain('href="https://example.org/new"');
    expect(plainText(html)).toMatch(/Jan 1979 to Nov 2026/);
    expect(buttons(html).some((b) => /instead/.test(b.name))).toBe(false);
  });

  it("offers a retired dataset's successor", () => {
    const html = inspect("dataset", { id: "old" });
    expect(plainText(html)).toContain("Smith 2009");
    expect(buttons(html).map((b) => b.name)).toContain("Use New One instead");
  });

  it("still shows a dataset that we don't have", () => {
    expect(inspect("dataset", { id: "gone" })).toMatch(/<option[^>]*selected=""[^>]*>gone/);
  });

  it("says what is wrong", () => {
    expect(plainText(inspect("low-pass", { harmonic: 12 }, ["new"]))).toContain("New One: Low-pass needs harmonics, so put a Fourier before it.");
  });

  it("lists several inputs, to put them in order", () => {
    const html = inspect("graph", {}, ["new", "ice", "old"]);
    expect(plainText(html)).toMatch(/New One.*Ice.*Old One/);
    const order = buttons(html).filter((b) => /^Move .* (up|down)$/.test(b.name));
    expect(order).toEqual([
      { name: "Move New One up", disabled: true }, { name: "Move New One down", disabled: false },
      { name: "Move Ice up", disabled: false }, { name: "Move Ice down", disabled: false },
      { name: "Move Old One up", disabled: false }, { name: "Move Old One down", disabled: true },
    ]);
    expect(buttons(inspect("mean", { samples: 1 }, ["new"])).some((b) => b.name.startsWith("Move"))).toBe(false);
  });

  it("can delete or duplicate anything but the Graph", () => {
    const names = (html: string) => buttons(html).map((b) => b.name);
    expect(names(inspect("mean", { samples: 1 }))).toEqual(expect.arrayContaining(["Delete", "Duplicate"]));
    expect(names(inspect("graph", {}))).not.toContain("Delete");
    expect(names(inspect("graph", {}))).not.toContain("Duplicate");
  });
});
