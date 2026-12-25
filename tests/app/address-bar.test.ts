import type { DocState } from "@sandtreader/collab/protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { keepAddress } from "../../src/app/address-bar";
import { createStore, type DocumentStore } from "../../src/model/store";
import { make } from "../model/helpers";

const OLD = "/plot/wti2/mean:12.5";
const edit = (samples: number) => store.commit({ type: "props_changed", id: "m", props: { "param.samples": samples } });

let store: DocumentStore;
let shown: string[];
let kept: DocState | undefined;
const show = (address: string, document: DocState) => {
  shown.push(address);
  kept = document;
};
const wait = (ms: number) => vi.advanceTimersByTime(ms);

beforeEach(() => {
  vi.useFakeTimers();
  store = createStore(make("d>m m>g"));
  shown = [];
  kept = undefined;
});
afterEach(() => { vi.useRealTimers(); });

describe("the address", () => {
  it("is left alone until there is an edit", () => {
    keepAddress(store, OLD, show);
    wait(5000);
    expect(shown).toEqual([]);
  });

  it("is the graph's soon after an edit, and the browser has the document", () => {
    keepAddress(store, OLD, show);
    edit(5);
    wait(500);
    expect(shown).toEqual(["/plot/wti2/mean:5"]);
    expect(kept).toBe(store.state);
  });

  it("is given again if only the layout has changed, for the browser to keep that", () => {
    keepAddress(store, OLD, show);
    store.commit({ type: "props_changed", id: "m", props: { position: [7, 7] } });
    wait(500);
    expect(shown).toEqual(["/plot/wti2/mean:12"]);
    expect(kept!.entities.m!.props.position).toEqual([7, 7]);
  });

  it("changes once for edits in quick succession, such as a drag", () => {
    keepAddress(store, OLD, show);
    for (let i = 1; i <= 100; i++) {
      edit(i);
      wait(16);
    }
    wait(500);
    expect(shown).toEqual(["/plot/wti2/mean:100"]);
  });

  it("never changes more often than Safari allows, which is 100 times in 30 s", () => {
    keepAddress(store, OLD, show);
    for (const gap of [100, 200, 250, 300, 301, 350, 400, 500]) {
      shown = [];
      for (let ms = 0, i = 1; ms < 30_000; ms += gap, i++) {
        edit(gap * 1000 + i);
        wait(gap);
      }
      expect(shown.length, `${gap} ms apart`).toBeLessThan(90);
      wait(1000);
    }
  });

  it("goes back to what it was once everything is undone, and on again if it is done again", () => {
    keepAddress(store, OLD, show);
    edit(5);
    wait(500);
    store.undo();
    wait(500);
    store.redo();
    wait(500);
    expect(shown).toEqual(["/plot/wti2/mean:5", OLD, "/plot/wti2/mean:5"]);
  });

  it("is left alone once stopped, even with a change on its way", () => {
    const stop = keepAddress(store, OLD, show);
    edit(1);
    stop();
    edit(2);
    wait(5000);
    expect(shown).toEqual([]);
  });
});
