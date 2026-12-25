import { describe, expect, it, vi } from "vitest";
import { remove, setParam } from "../../src/model/edits";
import { createStore } from "../../src/model/store";
import { make, node, wires } from "./helpers";

const samples = (store: ReturnType<typeof createStore>) => node(store.state, "m").params.samples;
const open = () => createStore(make("d>m m>g"));

describe("the store", () => {
  it("makes changes, and tells whoever is listening", () => {
    const store = open();
    const listener = vi.fn();
    const stop = store.subscribe(listener);
    const before = store.state;
    store.commit(setParam("m", "samples", 60));
    expect(samples(store)).toBe(60);
    expect(store.state).not.toBe(before);
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
    store.undo();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("undoes and redoes, one change at a time", () => {
    const store = open();
    const before = structuredClone(store.state);
    expect([store.canUndo, store.canRedo]).toEqual([false, false]);
    store.commit(setParam("m", "samples", 60));
    store.commit(remove(store.state, ["m"])!);
    expect(wires(store.state)).toBe("d>g");
    store.undo();
    expect(samples(store)).toBe(60);
    expect(wires(store.state)).toBe("m>g d>m");
    expect([store.canUndo, store.canRedo]).toEqual([true, true]);
    store.undo();
    expect(store.state).toEqual(before);
    expect(store.canUndo).toBe(false);
    store.redo();
    store.redo();
    expect(wires(store.state)).toBe("d>g");
    expect(store.canRedo).toBe(false);
  });

  it("does nothing if there is nothing to undo or redo", () => {
    const store = open();
    const { state } = store;
    store.undo();
    store.redo();
    expect(store.state).toBe(state);
  });

  it("forgets what was undone once something else is done", () => {
    const store = open();
    store.commit(setParam("m", "samples", 60));
    store.undo();
    store.commit(setParam("m", "samples", 24));
    expect(store.canRedo).toBe(false);
    store.undo();
    expect(samples(store)).toBeUndefined();
  });

  it("undoes the whole of a drag at once", () => {
    const store = open();
    store.commit(setParam("m", "samples", 2));
    store.beginGesture();
    for (const n of [3, 4, 5]) store.commit(setParam("m", "samples", n));
    store.endGesture();
    store.commit(setParam("m", "samples", 6));
    store.undo();
    expect(samples(store)).toBe(5);
    store.undo();
    expect(samples(store)).toBe(2);
    store.redo();
    expect(samples(store)).toBe(5);
  });

  it("has nothing to undo after a drag that went nowhere", () => {
    const store = open();
    store.beginGesture();
    store.endGesture();
    expect(store.canUndo).toBe(false);
  });

  it("can undo in the middle of a drag, which ends it", () => {
    const store = open();
    store.beginGesture();
    store.commit(setParam("m", "samples", 3));
    expect(store.canUndo).toBe(true);
    store.undo();
    expect(samples(store)).toBeUndefined();
    store.commit(setParam("m", "samples", 4));
    store.commit(setParam("m", "samples", 5));
    store.undo();
    expect(samples(store)).toBe(4);
  });
});
