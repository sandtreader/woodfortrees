import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createEngine, legend, monthIndex, type Dataset } from "../../src/engine";
import { readAddress } from "../../src/model/read-address";
import { catalogue, describeGraph } from "./helpers";

const read = (path: string) => readAddress(path, catalogue);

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

describe("what new addresses can have", () => {
  const drawn = (path: string) => describeGraph(read(path).graph);
  const messages = (path: string) => read(path).notices.map((n) => n.message);

  it("has several sources into the same step, with commas", () => {
    expect(drawn("gistemp,rss/mean:12")).toEqual({ curves: ["mean(12)[dataset(gistemp) dataset(rss)]"], loose: [], count: 3 });
    expect(drawn("gistemp/mean:12/plot/rss/mean:12").count).toBe(4);
    expect(drawn("rss,uah,sine:10/baseline:1981:2011/average/mean:12").curves).toEqual([
      "mean(12)[average()[baseline(1981,2011)[dataset(rss) dataset(uah6.1) test-signal(sine,10)]]]",
    ]);
    expect(drawn("gistemp%2Crss/average").curves).toEqual(["average()[dataset(gistemp) dataset(rss)]"]);
  });

  it("draws each of several sources if there is no step", () => {
    expect(drawn("gistemp,rss/plot/uah")).toEqual({ curves: ["dataset(gistemp)", "dataset(rss)", "dataset(uah6.1)"], loose: [], count: 3 });
  });

  it("names a point, to go on from later", () => {
    expect(drawn("gistemp/from:1979/as:a/plot/rss/offset:-0.14/as:b/plot/a,b/average")).toEqual({
      curves: ["average()[range(1979,)[dataset(gistemp)] offset(-0.14)[dataset(rss)]]"], loose: [], count: 5,
    });
    expect(drawn("gistemp/mean:12/as:a/plot/a/plot/a/trend")).toEqual({
      curves: ["mean(12)[dataset(gistemp)]", "trend()[mean(12)[dataset(gistemp)]]"], loose: [], count: 3,
    });
  });

  it("draws a curve that has a name along the way, but not at its end", () => {
    expect(drawn("gistemp/as:a/mean:12/plot/a/trend")).toEqual({
      curves: ["mean(12)[dataset(gistemp)]", "trend()[dataset(gistemp)]"], loose: [], count: 3,
    });
    expect(drawn("gistemp/mean:12/as:a/plot/rss")).toEqual({
      curves: ["dataset(rss)"], loose: ["mean(12)[dataset(gistemp)]"], count: 3,
    });
  });

  it("shares a point that has a name by that name only", () => {
    expect(drawn("gistemp/mean:12/plot/gistemp/mean:12/as:a/plot/a")).toEqual({
      curves: ["mean(12)[dataset(gistemp)]", "mean(12)[dataset(gistemp)]"], loose: [], count: 3,
    });
    expect(drawn("gistemp/as:a/plot/gistemp,a/average")).toEqual({
      curves: ["average()[dataset(gistemp) dataset(gistemp)]"], loose: [], count: 3,
    });
  });

  it("uses a name before a dataset called the same, but only once it has been given", () => {
    expect(drawn("rss/as:gistemp/plot/gistemp").curves).toEqual(["dataset(rss)"]);
    expect(messages("a/plot/rss/as:a")).toEqual(["There is no dataset called “a”, so we have left it out."]);
  });

  it("can use the same name again", () => {
    expect(drawn("rss/as:a/plot/a/plot/uah/as:a/plot/a").curves).toEqual(["dataset(rss)", "dataset(uah6.1)"]);
  });

  it("can give one name to several sources", () => {
    expect(drawn("rss,uah/as:both/plot/both/average/plot/both,gistemp/mean:12")).toEqual({
      curves: ["average()[dataset(rss) dataset(uah6.1)]", "mean(12)[dataset(rss) dataset(uah6.1) dataset(gistemp)]"], loose: [], count: 5,
    });
    expect(drawn("rss,~uah/as:both/plot/both/average/plot/~both").curves).toEqual([
      "average()[dataset(rss) ~dataset(uah6.1)]", "~dataset(rss)", "~dataset(uah6.1)",
    ]);
  });

  it("has a wire that is off", () => {
    expect(drawn("gistemp,~rss/average").curves).toEqual(["average()[dataset(gistemp) ~dataset(rss)]"]);
    expect(drawn("gistemp/mean:12/as:a/plot/~a/plot/~rss").curves).toEqual(["~mean(12)[dataset(gistemp)]", "~dataset(rss)"]);
  });

  it("has steps with no input, if they have a name", () => {
    expect(drawn("none/mean:12/as:a/plot/a/trend")).toEqual({ curves: ["trend()[mean(12)]"], loose: [], count: 2 });
    expect(drawn("none/mean:12")).toEqual({ curves: [], loose: [], count: 0 });
    expect(drawn("none")).toEqual({ curves: [], loose: [], count: 0 });
    expect(messages("none/mean:12/as:a/plot/none/plot/none,rss/as:b/plot/none/as:c/plot/c")).toEqual([]);
  });

  it("shares the steps that curves start with after several sources too", () => {
    expect(drawn("rss,uah/average/plot/rss,uah/average/trend").count).toBe(4);
    expect(drawn("rss,uah/average/plot/uah,rss/average").count).toBe(4);
    expect(drawn("rss,uah/average/plot/rss,~uah/average").count).toBe(4);
  });

  it("has a Baseline and a Range with two times, and either can be blank", () => {
    const steps = ["baseline:1981:2011", "baseline:1981", "baseline::2011", "baseline", "baseline::", "range:1981:2011", "range::2011", "range"];
    expect(steps.map((step) => drawn(`rss/${step}`).curves[0]!.replace("[dataset(rss)]", ""))).toEqual([
      "baseline(1981,2011)", "baseline(1981,)", "baseline(,2011)", "baseline(,)", "baseline(,)", "range(1981,2011)", "range(,2011)", "range(,)",
    ]);
  });

  it("makes one Range only of a from and a to", () => {
    expect(drawn("rss/range:1981/to:2011").curves).toEqual(["range(,2011)[range(1981,)[dataset(rss)]]"]);
    expect(drawn("rss/from:1981/range::2011").curves).toEqual(["range(,2011)[range(1981,)[dataset(rss)]]"]);
    expect(drawn("rss/from:1981/as:a/to:2011").curves).toEqual(["range(,2011)[range(1981,)[dataset(rss)]]"]);
  });

  it("has dates as well as years, and very small numbers", () => {
    expect(drawn("rss/from:1979-06/to:2026-12-25").curves).toEqual(["range(1979-06,2026-12-25)[dataset(rss)]"]);
    expect(drawn("rss/range:2026-12-25T0930:2026-12-25T093005.250Z").curves).toEqual([
      "range(2026-12-25T09:30,2026-12-25T09:30:05.250Z)[dataset(rss)]",
    ]);
    expect(drawn("rss/scale:1e-7/offset:-2.5e+30").curves).toEqual(["offset(-2.5e+30)[scale(1e-7)[dataset(rss)]]"]);
    // As the old site read them
    expect(drawn("rss/from:1979-13").curves).toEqual(["range(1979,)[dataset(rss)]"]);
  });

  it("says what is wrong with a time or a name, and carries on without it", () => {
    expect(messages("rss/baseline:1981:soon")).toEqual(["The step “baseline” needs years or dates, so we have left it out."]);
    expect(messages("rss/as:2/mean:12")).toEqual(["“2” can't be a name, because names start with a letter, so we have left it out."]);
    expect(messages("rss/as:/mean:12")).toEqual(["“” can't be a name, because names start with a letter, so we have left it out."]);
    expect(drawn("rss/as:2").curves).toEqual(["dataset(rss)"]);
  });

  it("leaves out only what it doesn't know of several sources, and says so once", () => {
    expect(drawn("wobble,rss,wti/average").curves).toEqual(["average()[dataset(rss)]"]);
    expect(messages("wobble/mean:12/as:a/plot/a,rss/average/plot/a/trend")).toEqual(["There is no dataset called “wobble”, so we have left it out."]);
    expect(drawn("wobble/mean:12/as:a/plot/a,rss/average/plot/a/trend")).toEqual({ curves: ["average()[dataset(rss)]"], loose: [], count: 2 });
  });

  it("links to the same graph with a dataset's successor, wherever it is", () => {
    const { notices } = read("rss,~hadcrut4gl/average/as:a/plot/hadcrut4gl,wti/mean:12/plot/a");
    expect(notices.map((n) => n.link?.path)).toEqual([
      "/plot/rss,~hadcrut5gl/average/as:a/plot/hadcrut5gl,wti/mean:12/plot/a",
      "/plot/rss,~hadcrut4gl/average/as:a/plot/hadcrut4gl,wti2/mean:12/plot/a",
    ]);
    const named = read("hadcrut4gl/as:uah6/plot/uah6/plot/uah6,uah6-land/average").notices;
    expect(named.map((n) => n.link?.path)).toEqual([
      "/plot/hadcrut5gl/as:uah6/plot/uah6/plot/uah6,uah6-land/average",
      "/plot/hadcrut4gl/as:uah6/plot/uah6/plot/uah6,uah6.1-land/average",
    ]);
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
