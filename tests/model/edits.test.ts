import { applyChange, type Change, type DocState } from "@sandtreader/collab/protocol";
import { describe, expect, it } from "vitest";
import {
  addBeside, addNode, canConnect, connect, duplicate, insertOnWire, move, reconnect, remove, reorder, setDisabled,
  setParam, tidy, type Added,
} from "../../src/model/edits";
import { readDocument } from "../../src/model/document";
import { NODE, SPACING } from "../../src/model/layout";
import { make, node, overlaps, wires } from "./helpers";

const after = (state: DocState, change: Change | undefined) => applyChange(state, change!);
/** The wires after adding a node, which is called "new". */
const added = (state: DocState, { change, id }: Added) => wires(after(state, change), { [id]: "new" });

/** That everything is still drawn from left to right with nothing overlapping. */
function expectNeat(state: DocState) {
  const { nodes, edges } = readDocument(state);
  const x = (id: string) => nodes.find((n) => n.id === id)!.position.x;
  expect(overlaps(nodes)).toEqual([]);
  for (const e of edges) expect(x(e.target) - x(e.source), e.id).toBeGreaterThan(NODE.width);
}

describe("a new module", () => {
  it("has a place, its default settings and no wires", () => {
    const state = make("d>g");
    const { change, id } = addNode(state, "mean", { x: 5, y: 6 });
    expect(node(after(state, change), id)).toEqual({ id, type: "mean", params: { samples: 12 }, position: { x: 5, y: 6 } });
    expect(added(state, { change, id })).toBe("d>g new");
  });

  it("never has the id of another", () => {
    const state = make("d>g");
    expect(new Set(Array.from({ length: 50 }, () => addNode(state, "mean", { x: 0, y: 0 }).id)).size).toBe(50);
  });

  it("goes after the one selected, and takes over its wires", () => {
    const state = make("d1>g d2>m d2>g! m>g", { d1: [0, 0], d2: [0, 1], m: [1, 1], g: [2, 0] });
    expect(added(state, addBeside(state, "offset", "d1"))).toBe("new>g d2>g! m>g d2>m d1>new");
    expect(added(state, addBeside(state, "offset", "d2"))).toBe("d1>g new>g! m>g new>m d2>new");
    expect(added(state, addBeside(state, "offset", "m"))).toBe("d1>g d2>g! new>g d2>m m>new");
  });

  it("goes before the Graph if that or nothing is selected, and so works on every curve", () => {
    const state = make("d1>g d2>g! d3>g", { d1: [0, 0], d2: [0, 1], d3: [0, 2], g: [1, 1] });
    expect(added(state, addBeside(state, "mean", "g"))).toBe("new>g d1>new d2>new! d3>new");
    expect(added(state, addBeside(state, "mean"))).toBe("new>g d1>new d2>new! d3>new");
  });

  it("feeds the one selected if it is a source, or the Graph if that can't be fed", () => {
    const state = make("d>m m>g");
    expect(added(state, addBeside(state, "dataset", "m"))).toBe("m>g d>m new>m");
    expect(added(state, addBeside(state, "dataset", "g"))).toBe("m>g new>g d>m");
    expect(added(state, addBeside(state, "test-signal", "d"))).toBe("m>g new>g d>m");
    expect(added(state, addBeside(state, "dataset"))).toBe("m>g new>g d>m");
  });

  it("can go in the middle of a wire, and keeps its place and whether it is off", () => {
    const state = make("d1>g d2>g! d3>g", { d1: [0, 0], d2: [0, 1], d3: [0, 2], g: [3, 1] });
    const at = { x: 230, y: 300 };
    const inserted = insertOnWire(state, "mean", "d2-g", at);
    expect(added(state, inserted)).toBe("d1>g new>g! d3>g d2>new");
    expect(node(after(state, inserted.change), inserted.id).position).toEqual(at);
  });

  it("has room made for it on a wire that is too short", () => {
    const state = make("d1>m m>g d2>g", { d1: [0, 0], m: [1, 0], g: [2, 0], d2: [0, 1] });
    const { change, id } = insertOnWire(state, "offset", "d1-m", { x: 98, y: 5 });
    const now = after(state, change);
    expectNeat(now);
    expect(node(now, id).position).toEqual({ x: SPACING.x, y: 5 });
    expect(node(now, "d1").position).toEqual({ x: 0, y: 0 });
  });

  it("has room made for it", () => {
    const state = make("d1>m d2>m m>g", { d1: [0, 0], d2: [0, 1], m: [1, 0], g: [2, 0] });
    for (const beside of ["d1", "d2", "m", "g", undefined]) {
      expectNeat(after(state, addBeside(state, "offset", beside).change));
      expectNeat(after(state, addBeside(state, "dataset", beside).change));
    }
    expectNeat(after(state, insertOnWire(state, "offset", "m-g").change));
  });

  it("doesn't move anything if there is room already", () => {
    const state = make("d>g", { d: [0, 0], g: [2, 0] });
    const { change, id } = addBeside(state, "mean", "d");
    const { nodes } = readDocument(after(state, change));
    expect(nodes.find((n) => n.id === "g")!.position.x).toBe(2 * SPACING.x);
    expect(nodes.find((n) => n.id === id)!.position).toEqual({ x: SPACING.x, y: 0 });
  });

  it("can be added again and again, always neatly", () => {
    let state = make("d>g");
    let last: string | undefined;
    for (const type of ["mean", "dataset", "trend", "dataset", "dataset", "scale", "baseline"]) {
      const { change, id } = addBeside(state, type, last);
      state = after(state, change);
      last = id;
      expectNeat(state);
    }
  });
});

describe("taking away", () => {
  const removed = (state: DocState, ...ids: string[]) => wires(after(state, remove(state, ids)));

  it("joins up what was either side of a step", () => {
    expect(removed(make("d>m m>o o>g"), "m")).toBe("o>g d>o");
    expect(removed(make("d>m m>o o>g"), "m", "o")).toBe("d>g");
  });

  it("keeps the order of the curves", () => {
    expect(removed(make("d1>g d2>m d3>m m>g d4>g"), "m")).toBe("d1>g d2>g d3>g d4>g");
  });

  it("takes a source's wires with it", () => {
    expect(removed(make("d1>g d2>m m>g"), "d2")).toBe("d1>g m>g");
  });

  it("doesn't make a second wire where there is one", () => {
    expect(removed(make("d>g d>m m>g"), "m")).toBe("d>g");
  });

  it("keeps a curve off if any wire on its way was", () => {
    expect(removed(make("d>m! m>g"), "m")).toBe("d>g!");
    expect(removed(make("d>m m>g!"), "m")).toBe("d>g!");
  });

  it("can take just wires, and doesn't join across one that goes too", () => {
    expect(removed(make("d>m m>g"), "d-m")).toBe("m>g d");
    expect(removed(make("d>m m>g"), "m", "m-g")).toBe("d g");
  });

  it("never takes the Graph", () => {
    const state = make("d>g");
    expect(remove(state, ["g"])).toBeUndefined();
    expect(removed(state, "d", "g")).toBe("g");
    expect(remove(state, [])).toBeUndefined();
    expect(remove(state, ["nothing"])).toBeUndefined();
  });
});

describe("wires", () => {
  const state = make("d1>m m>o o>g d2>g");

  it("can go anywhere that makes sense", () => {
    expect(canConnect(state, "d2", "m")).toBe(true);
    expect(canConnect(state, "d1", "g")).toBe(true);
    expect(wires(after(state, connect(state, "d1", "g")))).toBe("o>g d2>g d1>g d1>m m>o");
  });

  it("can't double up, go in a loop, into a source or out of the Graph", () => {
    for (const [source, target] of [["d2", "g"], ["m", "m"], ["o", "m"], ["m", "d1"], ["g", "m"], ["m", "nowhere"]] as const) {
      expect(canConnect(state, source, target), `${source}>${target}`).toBe(false);
      expect(connect(state, source, target)).toBeUndefined();
    }
  });

  it("can be moved at either end, and keep their order in the same node", () => {
    const two = make("d1>g d2>g d3>m");
    expect(wires(after(two, reconnect(two, "d1-g", "m", "g")))).toBe("m>g d2>g d3>m d1");
    expect(wires(after(two, reconnect(two, "d1-g", "d1", "m")))).toBe("d2>g d3>m d1>m");
    expect(reconnect(two, "d1-g", "d2", "g")).toBeUndefined();
    expect(reconnect(two, "d1-g", "d1", "g")).toBeUndefined();
  });

  it("can turn round, as the old wire isn't in the way", () => {
    const pair = make("m1>m2 g");
    expect(wires(after(pair, reconnect(pair, "m1-m2", "m2", "m1")))).toBe("m2>m1 g");
  });

  it("can be switched off and on", () => {
    const off = after(state, setDisabled("m-o", true));
    expect(wires(off)).toBe("o>g d2>g d1>m m>o!");
    expect(after(off, setDisabled("m-o", false))).toEqual(state);
  });

  it("can change places", () => {
    const three = make("d1>g d2>g d3>g");
    expect(wires(after(three, reorder(three, "d3-g", -1)))).toBe("d1>g d3>g d2>g");
    expect(wires(after(three, reorder(three, "d1-g", 1)))).toBe("d2>g d1>g d3>g");
    expect(reorder(three, "d1-g", -1)).toBeUndefined();
    expect(reorder(three, "d3-g", 1)).toBeUndefined();
  });

  it("can change places after some have gone", () => {
    const state = make("d1>g d2>g d3>g d4>g");
    const fewer = after(state, remove(state, ["d2-g"]));
    expect(wires(after(fewer, reorder(fewer, "d3-g", -1)))).toBe("d3>g d1>g d4>g d2");
  });
});

describe("copies", () => {
  const copied = (state: DocState, ...ids: string[]) => {
    const { change, ids: copies } = duplicate(state, ids)!;
    const originals = ids.filter((id) => node(state, id).type !== "graph");
    return wires(after(state, change), Object.fromEntries(copies.map((id, i) => [id, `${originals[i]}'`])));
  };

  it("are wired as the originals are", () => {
    expect(copied(make("d>m m>g"), "d", "m")).toBe("m>g m'>g d>m d'>m'");
    expect(copied(make("d>m m>g"), "m")).toBe("m>g m'>g d>m d>m'");
    expect(copied(make("d>m! m>g"), "m")).toBe("m>g m'>g d>m! d>m'!");
  });

  it("have the same settings, but aren't on top", () => {
    const start = make("d>m m>g");
    const state = after(start, setParam("m", "samples", 60));
    const { change, ids } = duplicate(state, ["m"])!;
    expect(node(after(state, change), ids[0]!).params).toEqual({ samples: 60 });
    expect(overlaps(readDocument(after(state, change)).nodes)).toEqual([]);
  });

  it("can't be made of the Graph", () => {
    expect(duplicate(make("d>g"), ["g"])).toBeUndefined();
    expect(copied(make("d>g"), "d", "g")).toBe("d>g d'>g");
  });
});

describe("moving", () => {
  it("puts each node where it is told", () => {
    const state = after(make("d>g"), move(new Map([["d", { x: -5, y: 7 }], ["g", { x: 300, y: 1 }]])));
    expect(node(state, "d").position).toEqual({ x: -5, y: 7 });
    expect(node(state, "g").position).toEqual({ x: 300, y: 1 });
  });

  it("tidies up, unless it is tidy already", () => {
    const heap = make("d1>m m>g d2>g", { d1: [0, 0], m: [0, 0], g: [0, 0], d2: [0, 0] });
    const neat = after(heap, tidy(heap));
    expectNeat(neat);
    expect(tidy(neat)).toBeUndefined();
  });
});
