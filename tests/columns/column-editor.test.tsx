import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ColumnEditor } from "../../src/columns/ColumnEditor";
import { withParam, withSource, withStep } from "../../src/columns/changes";
import { createEngine, modules, monthIndex, type Dataset } from "../../src/engine";
import type { Column } from "../../src/model/columns";
import { readDocument, toDocument } from "../../src/model/document";
import { arrange } from "../../src/model/layout";
import { readAddress } from "../../src/model/read-address";
import { createStore } from "../../src/model/store";
import { catalogue } from "../model/helpers";

const monthly = (id: string): Dataset => ({
  sourceId: id, name: catalogue.datasets.find((d) => d.id === id)!.name, history: [], valueUnit: "°C",
  axis: { kind: "calendar", start: monthIndex(1979), step: 1 }, values: Float64Array.from({ length: 480 }, (_, i) => Math.sin(i)),
});

/** The table for an address. */
function render(path: string): string {
  const store = createStore(toDocument(arrange(readAddress(path, catalogue).graph)));
  const graph = readDocument(store.state);
  const results = createEngine({ dataset: monthly }).evaluate(graph, graph.nodes.map((n) => n.id));
  return renderToStaticMarkup(
    <ColumnEditor store={store} graph={graph} catalogue={catalogue} results={results} onGraphical={() => {}} />,
  );
}

const plainText = (html: string) =>
  html.replace(/<[^>]*>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const nameOf = (attributes: string) => attributes.match(/aria-label="([^"]*)"/)?.[1];
/** Each list, with what is chosen in it. */
const lists = (html: string) => [...html.matchAll(/<select([^>]*)>(.*?)<\/select>/gs)].map(([, attributes, inside]) => {
  const options = [...inside!.matchAll(/<option([^>]*)>(.*?)<\/option>/g)].map(([, own, text]) => ({ own: own!, text: plainText(text!) }));
  return {
    name: nameOf(attributes!), chosen: (options.find((o) => / selected/.test(o.own)) ?? options[0])!.text, options: options.map((o) => o.text),
    groups: [...inside!.matchAll(/<optgroup label="([^"]*)"/g)].map((m) => plainText(m[1]!)),
  };
});
const chosen = (html: string) => lists(html).map((l) => `${l.name}: ${l.chosen}`);
const inputs = (html: string) => [...html.matchAll(/<input([^>]*)>/g)].map(([, own]) => `${nameOf(own!)}: ${own!.match(/value="([^"]*)"/)?.[1]}`);
const buttons = (html: string) => [...html.matchAll(/<button([^>]*)>(.*?)<\/button>/gs)].map(([, own, inside]) => nameOf(own!) ?? plainText(inside!));

describe("the table", () => {
  it("has a column for each curve, with its data, its steps, and a blank one to add another", () => {
    const html = render("gistemp,rss/from:1979/mean:12/plot/gistemp/trend");
    expect(chosen(html)).toEqual([
      "Series 1 data: GISTEMP", "Series 1 step 1: From (time)", "Series 1 step 2: Mean (samples)", "Series 1 step 3: -",
      "Series 2 data: RSS", "Series 2 step 1: From (time)", "Series 2 step 2: Mean (samples)", "Series 2 step 3: -",
      "Series 3 data: GISTEMP", "Series 3 step 1: Linear trend", "Series 3 step 2: -",
    ]);
    expect(inputs(html)).toEqual([
      "Series 1 step 1 time: 1979", "Series 1 step 2 samples: 12", "Series 2 step 1 time: 1979", "Series 2 step 2 samples: 12",
    ]);
  });

  it("has a box for each setting", () => {
    expect(inputs(render("gistemp/baseline:1981:2011/offset:-0.4"))).toEqual([
      "Series 1 step 1 from: 1981", "Series 1 step 1 to: 2011", "Series 1 step 2 amount: −0.4",
    ]);
  });

  it("offers every step but Average, which isn't for one series, in groups", () => {
    const { options, groups } = lists(render("gistemp"))[1]!;
    const steps = modules.filter((m) => m.ports.length === 2 && m.type !== "average");
    expect(options[0]).toBe("-");
    expect(options.slice(1).map((text) => text.replace(/ \(.*/, ""))).toEqual(steps.map((m) => m.name));
    expect(options).toContain("Low-pass (harmonic)");
    expect(options).toContain("Baseline (from, to)");
    expect(groups).toEqual([...new Set(steps.map((m) => m.group))]);
  });

  it("offers every dataset and test signal, with those no longer updated last", () => {
    const { options, groups } = lists(render("gistemp"))[0]!;
    for (const { name } of catalogue.datasets) expect(options).toContain(name);
    expect(options).toEqual(expect.arrayContaining(["Sine", "Square", "Sawtooth", "Triangle", "Noise"]));
    expect(groups.slice(-2)).toEqual(["Test signals", "No longer updated"]);
  });

  it("says if data is no longer updated, and offers what to use instead", () => {
    const html = render("hadcrut4gl/plot/hadcrut5gl");
    expect(plainText(html).match(/No longer updated\./g)).toHaveLength(1);
    expect(buttons(html)).toContain("Use HadCRUT5 instead");
  });

  it("has a test signal's cycles, but noise has none", () => {
    const html = render("sine:10/plot/noise");
    expect(chosen(html).filter((text) => text.includes("data"))).toEqual(["Series 1 data: Sine", "Series 2 data: Noise"]);
    expect(inputs(html)).toEqual(["Series 1 cycles: 10"]);
  });

  it("can add a series, delete one of several, and go back to the graph", () => {
    expect(buttons(render("gistemp"))).toEqual(["Add series", "Graphical"]);
    expect(buttons(render("gistemp/plot/rss"))).toEqual(["Delete series 1", "Delete series 2", "Add series", "Graphical"]);
  });

  it("has a blank series if there is nothing yet", () => {
    expect(chosen(render("none"))).toEqual(["Series 1 data: Choose data…", "Series 1 step 1: -"]);
  });

  it("has an Average as the data of its series, and says where to change it", () => {
    const html = render("gistemp,rss/average/mean:12");
    expect(chosen(html)).toEqual(["Series 1 data: Average of GISTEMP, RSS", "Series 1 step 1: Mean (samples)", "Series 1 step 2: -"]);
    expect(plainText(html)).toContain("only be changed in the graphical editor");
  });

  it("says so if a series is off, and can turn it on", () => {
    const html = render("gistemp,~rss/mean:12");
    expect(buttons(html)).toContain("Turn on series 2");
    expect(buttons(html)).not.toContain("Turn on series 1");
  });

  it("says so if part of the graph isn't in the table", () => {
    expect(plainText(render("rss/mean:12/as:a/plot/gistemp"))).toContain("aren't shown here");
    expect(plainText(render("gistemp"))).not.toContain("aren't shown here");
  });

  it("shows a problem in the series that has it, and those of the graph as a whole", () => {
    const html = render("gistemp/plot/rss/low-pass:10");
    const [first, second] = html.split(/(?=<section)/).filter((part) => part.startsWith("<section"));
    expect(first).not.toContain("problem-mark");
    expect(second).toContain("problem-mark");
    expect(plainText(render("gistemp/plot/gistemp/fourier/magnitude"))).toMatch(/can.t|share|same chart/i);
  });

  it("only has the way back if there are too many series", () => {
    const html = render(Array.from({ length: 101 }, (_, i) => `sine:${i + 1}`).join(","));
    expect(plainText(html)).toContain("too many");
    expect(lists(html)).toEqual([]);
    expect(buttons(html)).toEqual(["Graphical"]);
  });
});

describe("a change to a series", () => {
  const mean = { id: "m", type: "mean", params: { samples: 60 } };
  const trend = { id: "t", type: "trend", params: {} };
  const column: Column = { source: { id: "d", type: "dataset", params: { id: "rss" } }, steps: [mean, trend] };

  it("adds a step at the end, with its default settings", () => {
    expect(withStep(column, 2, "last")).toEqual({ ...column, steps: [mean, trend, { type: "last", params: { samples: 120 } }] });
  });

  it("takes a step out, and those below move up", () => {
    expect(withStep(column, 0, "")).toEqual({ ...column, steps: [trend] });
    expect(withStep(column, 2, "")).toEqual(column);
  });

  it("makes a step another kind, and keeps any setting that both have", () => {
    expect(withStep(column, 0, "isolate").steps).toEqual([{ type: "isolate", params: { samples: 60 } }, trend]);
    expect(withStep(column, 0, "offset").steps).toEqual([{ type: "offset", params: { amount: 0 } }, trend]);
  });

  it("sets one setting", () => {
    expect(withParam(column, 0, "samples", 12).steps).toEqual([{ ...mean, params: { samples: 12 } }, trend]);
    expect(column.steps[0]!.params).toEqual({ samples: 60 });
  });

  it("chooses the data, which is the same node if it is still a dataset", () => {
    expect(withSource(column, "gistemp").source).toEqual({ id: "d", type: "dataset", params: { id: "gistemp" } });
    expect(withSource(column, "test-signal:sine").source).toEqual({ type: "test-signal", params: { shape: "sine", cycles: 1 } });
    const signal = { ...column, source: { id: "s", type: "test-signal", params: { shape: "sine", cycles: 10 } } };
    expect(withSource(signal, "test-signal:square").source).toEqual({ id: "s", type: "test-signal", params: { shape: "square", cycles: 10 } });
    expect(withSource({ steps: [mean] }, "rss")).toEqual({ source: { type: "dataset", params: { id: "rss" } }, steps: [mean] });
  });
});
