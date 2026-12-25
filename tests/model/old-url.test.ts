import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createEngine, legend, monthIndex, type Dataset } from "../../src/engine";
import type { Catalogue } from "../../src/model/catalogue";
import { readOldUrl } from "../../src/model/old-url";

// The real list of datasets, as the fetcher would put it in the catalogue
const sources = JSON.parse(readFileSync("fetch/sources.json", "utf8"));
const catalogue: Catalogue = {
  datasets: sources.datasets.map((d: { family: string }) => {
    const entry = { ...sources.families[d.family], ...d };
    return { ...entry, status: entry.retired ? "retired" : "live", start: "1850-01", end: "2021-12" };
  }),
  unsupported: sources.unsupported,
};

const read = (path: string) => readOldUrl(path, catalogue);

/** Each curve as the modules it goes through, in the order drawn: "dataset(uah6.1) mean(12)". */
function curves(path: string): string[] {
  const { nodes, edges } = read(path).graph;
  const node = (id: string) => nodes.find((n) => n.id === id)!;
  const text = (id: string): string => {
    const { type, params } = node(id);
    const inputs = edges.filter((e) => e.target === id);
    expect(inputs.length).toBeLessThanOrEqual(1);
    return [...inputs.map((e) => text(e.source)), `${type}(${Object.values(params).join(",")})`].join(" ");
  };
  const graph = nodes.find((n) => n.type === "graph")!;
  return edges.filter((e) => e.target === graph.id).sort((a, b) => a.order - b.order).map((e) => text(e.source));
}

describe("the path of an old address", () => {
  it("is a dataset and the steps it goes through", () => {
    expect(curves("gistemp")).toEqual(["dataset(gistemp)"]);
    expect(curves("gistemp/offset:-0.43/mean:12")).toEqual(["dataset(gistemp) offset(-0.43) mean(12)"]);
    expect(curves("esrl-co2/scale:0.2/detrend:70/isolate:60/last:12/every:12/compress:120")).toEqual([
      "dataset(esrl-co2) scale(0.2) detrend(70) isolate(60) last(12) every(12) compress(120)",
    ]);
  });

  it("can have several, in the order they are drawn", () => {
    expect(curves("rss/mean:12/plot/gistemp/plot/rss/trend")).toEqual([
      "dataset(rss) mean(12)", "dataset(gistemp)", "dataset(rss) trend()",
    ]);
  });

  it("makes one Range of a from and a to side by side, either way round", () => {
    expect(curves("gistemp/from:1981/to:2011")).toEqual(["dataset(gistemp) range(1981,2011)"]);
    expect(curves("gistemp/to:2011/from:1981")).toEqual(["dataset(gistemp) range(1981,2011)"]);
    expect(curves("gistemp/from:1997.5")).toEqual(["dataset(gistemp) range(1997.5,)"]);
    expect(curves("gistemp/to:2011/mean:12/from:1981")).toEqual(["dataset(gistemp) range(,2011) mean(12) range(1981,)"]);
    expect(curves("gistemp/from:1981/from:1990")).toEqual(["dataset(gistemp) range(1981,) range(1990,)"]);
  });

  it("can use every step the old site had", () => {
    expect(curves("noise/window/fourier/high-pass:2/low-pass:30/inverse-fourier/normalise")).toEqual([
      "test-signal(noise,1) window() fourier() high-pass(2) low-pass(30) inverse-fourier() normalise()",
    ]);
    expect(curves("gistemp/log/derivative/integral/magnitude")).toEqual([
      "dataset(gistemp) log() derivative() integral() magnitude()",
    ]);
  });

  it("knows the test signals", () => {
    expect(curves("sine:10/plot/square:2.5/plot/sawtooth/plot/triangle:3")).toEqual([
      "test-signal(sine,10)", "test-signal(square,2.5)", "test-signal(sawtooth,1)", "test-signal(triangle,3)",
    ]);
  });

  it("follows names that have changed", () => {
    expect(curves("uah")).toEqual(["dataset(uah6.1)"]);
    expect(curves("uah-land")).toEqual(["dataset(uah6.1-land)"]);
    expect(curves("gistemp-land")).toEqual(["dataset(gistemp-dts)"]);
  });

  it("puts up with untidiness", () => {
    expect(curves("gistemp/")).toEqual(["dataset(gistemp)"]);
    expect(curves("/gistemp//mean:12/")).toEqual(["dataset(gistemp) mean(12)"]);
    expect(curves("gistemp/plot/none/plot/plot/rss/")).toEqual(["dataset(gistemp)", "dataset(rss)"]);
    expect(curves("gistemp%2Fmean%3A12")).toEqual(["dataset(gistemp) mean(12)"]);
    expect(curves("gistemp/mean:12.9")).toEqual(["dataset(gistemp) mean(12)"]); // the old site dropped the fraction
    expect(read("%E0%A4%A").notices).toHaveLength(1); // not a valid address at all
  });

  it("shares the steps that several curves start with", () => {
    const { nodes } = read("uah/from:1990/mean:12/plot/uah/from:1990/trend/plot/uah").graph;
    expect(nodes.map((n) => n.type).sort()).toEqual(["dataset", "graph", "mean", "range", "trend"]);
  });

  it("draws the same curve only once", () => {
    expect(curves("rss/mean:12/plot/gistemp/plot/rss/mean:12")).toEqual(["dataset(rss) mean(12)", "dataset(gistemp)"]);
  });

  it("gives an empty graph if there is nothing in it", () => {
    expect(read("").graph.nodes.map((n) => n.type)).toEqual(["graph"]);
  });
});

describe("notices", () => {
  it("has none for an ordinary graph", () => {
    expect(read("gistemp/from:1979/mean:12/plot/uah/trend").notices).toEqual([]);
  });

  it("says why a dataset has gone, and links to the same graph with its replacement", () => {
    const { graph, notices } = read("wti/mean:12/plot/gistemp/mean:12");
    expect(notices).toHaveLength(1);
    expect(notices[0]!.message).toContain("WTI");
    expect(notices[0]!.message).toContain("HadCRUT4");
    expect(notices[0]!.link).toEqual({ text: "Use WTI2 instead", path: "/plot/wti2/mean:12/plot/gistemp/mean:12" });
    expect(graph.nodes.filter((n) => n.type === "dataset").map((n) => n.params.id)).toEqual(["gistemp"]);
  });

  it("says when a dataset has stopped, and links to its successor", () => {
    const { graph, notices } = read("hadcrut4gl/trend/plot/hadcrut4gl/mean:12");
    expect(notices).toHaveLength(1);
    expect(notices[0]!.message).toContain("HadCRUT4");
    expect(notices[0]!.message).toContain("December 2021");
    expect(notices[0]!.link).toEqual({ text: "Use HadCRUT5 instead", path: "/plot/hadcrut5gl/trend/plot/hadcrut5gl/mean:12" });
    expect(graph.nodes).toHaveLength(4);
  });

  it("only changes whole names in the link", () => {
    expect(read("uah6/plot/uah6-land").notices.map((n) => n.link?.path)).toEqual([
      "/plot/uah6.1/plot/uah6-land", "/plot/uah6/plot/uah6.1-land",
    ]);
  });

  it("has no link if a dataset stopped without a successor", () => {
    const { notices } = read("esrl-amo");
    expect(notices).toHaveLength(1);
    expect(notices[0]!.link).toBeUndefined();
  });

  it("names a dataset it doesn't know, and draws the rest", () => {
    const { notices } = read("covid-19:Italy/last:30/plot/nonsense/plot/gistemp");
    expect(notices.map((n) => n.message)).toEqual([expect.stringContaining("covid-19"), expect.stringContaining("nonsense")]);
    expect(curves("nonsense/plot/gistemp")).toEqual(["dataset(gistemp)"]);
  });

  it("names a step it doesn't know, and carries on without it", () => {
    expect(read("gistemp/wobble:3/mean:12").notices.map((n) => n.message)).toEqual([expect.stringContaining("wobble")]);
    expect(curves("gistemp/wobble:3/mean:12")).toEqual(["dataset(gistemp) mean(12)"]);
  });

  it("leaves out a step that needs a number and has none", () => {
    for (const step of ["mean", "mean:", "mean:abc", "scale:-"]) {
      expect(read(`gistemp/${step}`).notices.map((n) => n.message)).toEqual([expect.stringContaining(step.split(":")[0]!)]);
      expect(curves(`gistemp/${step}`)).toEqual(["dataset(gistemp)"]);
    }
  });
});

describe("the old site's own links", () => {
  const links = readFileSync("tests/model/old-links.txt", "utf8").trim().split("\n");
  const length = monthIndex(2026, 12) - monthIndex(1850);
  const dataset = (id: string): Dataset => ({
    sourceId: id, name: id, valueUnit: "°C", history: [],
    axis: { kind: "calendar", start: monthIndex(1850), step: 1 },
    values: Float64Array.from({ length }, (_, i) => Math.sin(i / 7) + i / 1000),
  });

  it.each(links)("%s", (link) => {
    const { graph, notices } = read(link.replace(/^plot\//, ""));
    const results = createEngine({ dataset }).evaluate(graph);
    const { outputs } = results.get(graph.nodes.find((n) => n.type === "graph")!.id)!;
    const errors = [...results.values()].flatMap((r) => r.issues).filter((i) => i.severity === "error").map((i) => i.message);

    if (link.includes("covid-19")) {
      expect(notices).toHaveLength(4);
      expect(outputs).toHaveLength(0);
    } else if (link === "plot/hadcrut4gl/low-pass:50") {
      expect(errors).toEqual([expect.stringContaining("Fourier")]); // a mistake in the old Help page
    } else {
      expect(errors).toEqual([]);
      const wanted = new Set(link.replace(/^plot\//, "").replace(/\/$/, "").split("/plot/").filter((p) => !p.startsWith("wti")));
      expect(outputs).toHaveLength(wanted.size);
      for (const output of outputs) expect(legend(output)).not.toBe("");
    }
  });
});
