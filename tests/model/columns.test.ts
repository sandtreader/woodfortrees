import { readFileSync } from "node:fs";
import { applyChange, type DocState } from "@sandtreader/collab/protocol";
import { describe, expect, it } from "vitest";
import { writePart } from "../../src/model/address-parts";
import { readColumns, writeColumns, type Column } from "../../src/model/columns";
import { readDocument, toDocument } from "../../src/model/document";
import { move } from "../../src/model/edits";
import { arrange } from "../../src/model/layout";
import { readAddress } from "../../src/model/read-address";
import { writeAddress } from "../../src/model/write-address";
import { catalogue, describeGraph, make, overlaps } from "./helpers";

const open = (path: string): DocState => toDocument(arrange(readAddress(path, catalogue).graph));
const columnsOf = (state: DocState): Column[] => readColumns(readDocument(state))!.columns;
/** Each column as it would be in an address, with a "~" if it is off. */
const texts = (columns: Column[]) => columns.map(({ source, steps, off }) =>
  (off ? "~" : "") + [source ? writePart(source) : "none", ...steps.map((s) => writePart(s))].join("/"));
const address = (state: DocState) => writeAddress(readDocument(state));

/** The document after an edit to its columns. */
function edit(state: DocState, change: (columns: Column[]) => Column[]): DocState {
  const made = writeColumns(state, change(columnsOf(state)));
  return made ? applyChange(state, made) : state;
}
const dataset = (id: string) => ({ type: "dataset", params: { id } });
const mean = (samples: number) => ({ type: "mean", params: { samples } });
/** With one column changed. */
const at = (n: number, change: (column: Column) => Column) => (columns: Column[]) =>
  columns.map((column, i) => (i === n ? change(column) : column));
/** With one setting of a step changed. */
const set = (n: number, step: number, params: Column["steps"][0]["params"]) =>
  at(n, (c) => ({ ...c, steps: c.steps.map((s, i) => (i === step ? { ...s, params: { ...s.params, ...params } } : s)) }));

describe("the columns of a graph", () => {
  it.each([
    ["one for each curve, in order", "rss/trend/plot/gistemp/from:1979/mean:12", ["rss/trend", "gistemp/from:1979/mean:12"]],
    ["no steps", "gistemp", ["gistemp"]],
    ["a test signal", "sine:10/scale:2", ["sine:10/scale:2"]],
    ["steps that several datasets share", "gistemp,rss/from:1979/mean:12", ["gistemp/from:1979/mean:12", "rss/from:1979/mean:12"]],
    ["curves that part on the way", "gistemp,rss/mean:12/as:a/plot/a/plot/a/trend",
      ["gistemp/mean:12", "rss/mean:12", "gistemp/mean:12/trend", "rss/mean:12/trend"]],
    ["curves that join on the way", "gistemp/mean:12/as:a/plot/a,rss/scale:2", ["gistemp/mean:12/scale:2", "rss/scale:2"]],
    ["wires that are off", "gistemp,~rss/mean:12/plot/uah6.1", ["gistemp/mean:12", "~rss/mean:12", "uah6.1"]],
    ["a step with nothing in it", "none/mean:12/as:a/plot/a/scale:2", ["none/mean:12/scale:2"]],
    ["the Graph alone", "none", []],
  ])("have %s", (_, path, expected) => {
    expect(texts(columnsOf(open(path)))).toEqual(expected);
  });

  it("say which nodes they are from, and which wire brings them", () => {
    const [a, b] = columnsOf(make("d1>m d2>m m>g"));
    expect([a!.source!.id, a!.steps[0]!.id, a!.wire]).toEqual(["d1", "m", "m-g"]);
    expect([b!.source!.id, b!.steps[0]!.id, b!.wire]).toEqual(["d2", "m", "m-g"]);
  });

  it("have an Average as if it were the data, as it makes one curve from several", () => {
    const [column, ...others] = columnsOf(open("gistemp/mean:12/as:a/plot/a,rss/average/scale:2/trend"));
    expect(others).toEqual([]);
    expect(column!.source!.type).toBe("average");
    expect(texts([column!])).toEqual(["average/scale:2/trend"]);
  });

  it("leave out nodes that don't feed the Graph, and say so", () => {
    expect(readColumns(readDocument(make("d1>g d2>m")))).toMatchObject({ columns: [{ source: { id: "d1" } }], loose: true });
    expect(readColumns(readDocument(make("d1>g")))!.loose).toBe(false);
  });

  it("aren't given if there are too many, however quickly they multiply", () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => `sine:${i + 1}`).join(",");
    expect(readColumns(readDocument(open(`${many(100)}/mean:12`)))!.columns).toHaveLength(100);
    expect(readColumns(readDocument(open(`${many(101)}/mean:12`)))).toBeUndefined();
    const doubling = Array.from({ length: 40 }, (_, i) => `m${i}>o${i} m${i}>p${i} o${i}>m${i + 1} p${i}>m${i + 1}`);
    const state = make(`d>m0 ${doubling.join(" ").replaceAll("p", "o9")} m40>g`);
    expect(readColumns(readDocument(state))).toBeUndefined();
  });

  it("don't go round a loop for ever", () => {
    expect(columnsOf(make("d>m1 m1>m2 m2>m1 m2>g")).length).toBeLessThan(5);
  });
});

describe("an edit to the columns", () => {
  it("is nothing if nothing has changed", () => {
    for (const path of ["none", "gistemp/from:1979/mean:12/plot/rss/trend", "gistemp,rss/mean:12", "gistemp,rss/average/mean:12", "gistemp,~rss"]) {
      const state = open(path);
      expect(writeColumns(state, columnsOf(state)), path).toBeUndefined();
    }
  });

  it("changes only the setting if that is all there is to it, so that nothing moves", () => {
    const moved = applyChange(make("d>m m>g"), move(new Map([["m", { x: 3, y: 500 }]])));
    const change = writeColumns(moved, set(0, 0, { samples: 24 })(columnsOf(moved)));
    expect(change).toEqual({ type: "props_changed", id: "m", props: { "param.samples": 24 } });
  });

  it("gives a column nodes of its own once it is no longer like the others", () => {
    expect(address(edit(open("gistemp,rss,uah6.1/mean:12"), set(1, 0, { samples: 24 }))))
      .toBe("gistemp/mean:12/plot/rss/mean:24/plot/uah6.1/mean:12");
  });

  it("shares nodes between neighbours whose steps are the same", () => {
    expect(address(edit(open("gistemp/mean:12/plot/rss/mean:24"), set(0, 0, { samples: 24 })))).toBe("gistemp,rss/mean:24");
    const after = edit(open("gistemp/mean:12/trend/plot/rss/mean:12"), at(1, (c) => ({ ...c, steps: [...c.steps, { type: "trend", params: {} }] })));
    expect(address(after)).toBe("gistemp,rss/mean:12/trend");
  });

  it("doesn't share them if that would put the curves in another order", () => {
    const after = edit(open("gistemp/mean:12/plot/uah6.1/plot/rss/mean:24"), set(2, 0, { samples: 12 }));
    expect(address(after)).toBe("gistemp/mean:12/plot/uah6.1/plot/rss/mean:12");
  });

  it("shares nodes as far as columns start the same", () => {
    const after = edit(open("gistemp/mean:12"), ([c]) => [c!, { ...c!, steps: [...c!.steps, { type: "trend", params: {} }] }]);
    expect(texts(columnsOf(after))).toEqual(["gistemp/mean:12", "gistemp/mean:12/trend"]);
    expect(describeGraph(readDocument(after)).count).toBe(3);
  });

  it("keeps two columns that are just the same", () => {
    for (const path of ["gistemp", "gistemp/mean:12"]) {
      const after = edit(open(path), ([c]) => [c!, c!]);
      expect(texts(columnsOf(after)), path).toEqual([path, path]);
      expect(texts(columnsOf(edit(after, ([a, b]) => [a!, b!, a!]))), path).toEqual([path, path, path]);
    }
  });

  it("adds a column, and takes one away with all that only it used", () => {
    const more = edit(open("gistemp/mean:12"), (columns) => [...columns, { source: dataset("rss"), steps: [mean(5)] }]);
    expect(address(more)).toBe("gistemp/mean:12/plot/rss/mean:5");
    expect(address(edit(more, ([, b]) => [b!]))).toBe("rss/mean:5");
    expect(address(edit(open("gistemp,rss/mean:12"), ([a]) => [a!]))).toBe("gistemp/mean:12");
    expect(address(edit(more, () => []))).toBe("none");
  });

  it("changes the data, or a step to another kind", () => {
    const state = open("gistemp/mean:12/trend");
    expect(address(edit(state, at(0, (c) => ({ ...c, source: { ...c.source!, params: { id: "rss" } } }))))).toBe("rss/mean:12/trend");
    const signal = { type: "test-signal", params: { shape: "sine", cycles: 3 } };
    expect(address(edit(state, at(0, (c) => ({ ...c, source: signal }))))).toBe("sine:3/mean:12/trend");
    const isolate = { type: "isolate", params: { samples: 12 } };
    expect(address(edit(state, at(0, (c) => ({ ...c, steps: [isolate, c.steps[1]!] }))))).toBe("gistemp/isolate:12/trend");
  });

  it("can come before the data is chosen", () => {
    const after = edit(open("gistemp"), (columns) => [...columns, { steps: [mean(12)] }]);
    expect(texts(columnsOf(after))).toEqual(["gistemp", "none/mean:12"]);
    expect(texts(columnsOf(edit(after, at(1, (c) => ({ ...c, source: dataset("rss") })))))).toEqual(["gistemp", "rss/mean:12"]);
  });

  it("keeps a column off, apart from others that are on", () => {
    const after = edit(open("gistemp,~rss/mean:12"), set(0, 0, { samples: 24 }));
    expect(texts(columnsOf(after))).toEqual(["gistemp/mean:24", "~rss/mean:12"]);
    const same = edit(after, set(1, 0, { samples: 24 }));
    expect(texts(columnsOf(same))).toEqual(["gistemp/mean:24", "~rss/mean:24"]);
    expect(texts(columnsOf(edit(same, at(1, ({ off, ...c }) => c))))).toEqual(["gistemp/mean:24", "rss/mean:24"]);
  });

  it("keeps an Average and all that feeds it, for as long as a column has it", () => {
    const state = open("gistemp/mean:12/as:a/plot/a,rss/average/scale:2/plot/gistemp");
    const after = edit(state, set(0, 0, { factor: 3 }));
    expect(describeGraph(readDocument(after)).curves)
      .toEqual(["scale(3)[average()[mean(12)[dataset(gistemp)] dataset(rss)]]", "dataset(gistemp)"]);
    // Whether or not it is said to be the same node
    for (const source of [dataset("uah6.1"), { ...dataset("uah6.1"), id: columnsOf(after)[0]!.source!.id! }]) {
      expect(address(edit(after, at(0, (c) => ({ ...c, source }))))).toBe("uah6.1/scale:3/plot/gistemp");
    }
  });

  it("leaves alone what doesn't feed the Graph", () => {
    // Whether or not it is said to be the same node
    for (const id of [undefined, "d1"]) {
      const after = edit(make("d1>o o>g d1>m"), at(0, (c) => ({ ...c, source: { ...dataset("rss"), ...(id && { id }) } })));
      expect(describeGraph(readDocument(after))).toMatchObject({ curves: ["offset()[dataset(rss)]"], loose: ["mean()[dataset()]"] });
    }
    // It may be a copy just made, so it isn't used for a column that is the same
    const same = edit(make("d1>g d1>m"), at(0, (c) => ({ ...c, steps: [{ type: "mean", params: {} }] })));
    expect(describeGraph(readDocument(same))).toMatchObject({ curves: ["mean()[dataset()]"], loose: ["mean()[dataset()]"] });
  });

  it("leaves a neat graph, with no two wires the same", () => {
    const after = edit(open("gistemp,rss,uah6.1/from:1979/mean:12"), set(1, 1, { samples: 24 }));
    const { nodes, edges } = readDocument(after);
    expect(overlaps(nodes)).toEqual([]);
    expect(new Set(edges.map((e) => `${e.source} ${e.target}`)).size).toBe(edges.length);
    expect(edges.filter((e) => e.target === "graph").map((e) => e.order).sort()).toEqual([0, 1, 2]);
  });

  it("never loses or changes a curve, whatever the graph", () => {
    const links = readFileSync("tests/model/old-links.txt", "utf8").split("\n").filter((line) => line && !line.startsWith("#"));
    const newer = ["gistemp,rss/mean:12/as:a/plot/a/plot/a/trend", "gistemp,rss/average/as:a/plot/a/plot/a,uah6.1/mean:12", "gistemp,~rss/mean:12/plot/gistemp"];
    for (const path of [...links, ...newer]) {
      const state = open(path);
      const before = columnsOf(state);
      const after = edit(state, () => before.map((c) => ({ ...c })));
      expect(texts(columnsOf(after)), path).toEqual(texts(before));
      // Once in this form it stays as it is
      expect(writeColumns(after, columnsOf(after)), path).toBeUndefined();
      const changed = edit(after, (columns) => [...columns, { source: dataset("rss"), steps: [mean(7)] }]);
      expect(texts(columnsOf(changed)), path).toEqual([...texts(before), "rss/mean:7"]);
    }
  });
});
