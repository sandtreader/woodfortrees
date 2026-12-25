// The one place where the document changes. After Delinya's store.

import { applyChange, applyChanges, type Change, type DocState } from "@sandtreader/collab/protocol";

export interface DocumentStore {
  readonly state: DocState;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /** Makes a change, as one step to undo. */
  commit(change: Change): void;
  /** Makes everything until endGesture() one step to undo, such as all of a drag. */
  beginGesture(): void;
  endGesture(): void;
  undo(): void;
  redo(): void;
  /** Calls `listener` after each change. Returns a way to stop. */
  subscribe(listener: () => void): () => void;
}

/** One step to undo. */
interface Step {
  /** What was done, in order. */
  forward: Change[];
  /** What undoes it, in order. */
  inverse: Change[];
}

export function createStore(initial: DocState): DocumentStore {
  let state = initial;
  let inGesture = false;
  /** The step that a gesture adds to, once it has changed something. */
  let gesture: Step | undefined;
  const undos: Step[] = [];
  const redos: Step[] = [];
  const listeners = new Set<() => void>();

  function replace(next: DocState): void {
    state = next;
    for (const listener of listeners) listener();
  }

  function endGesture(): void {
    inGesture = false;
    gesture = undefined;
  }

  return {
    get state() { return state; },
    get canUndo() { return undos.length > 0; },
    get canRedo() { return redos.length > 0; },

    commit(change) {
      const next = applyChange(state, change);
      if (next === state) return;
      let step = gesture;
      if (!step) {
        step = { forward: [], inverse: [] };
        undos.push(step);
        if (inGesture) gesture = step;
      }
      step.forward.push(change);
      step.inverse.unshift(invert(state, change));
      redos.length = 0;
      replace(next);
    },

    beginGesture() {
      endGesture();
      inGesture = true;
    },
    endGesture,

    undo() {
      endGesture();
      const step = undos.pop();
      if (!step) return;
      redos.push(step);
      replace(applyChanges(state, step.inverse));
    },

    redo() {
      endGesture();
      const step = redos.pop();
      if (!step) return;
      undos.push(step);
      replace(applyChanges(state, step.forward));
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

/** The change that takes the document back to how it was before this one. */
function invert(before: DocState, change: Change): Change {
  switch (change.type) {
    case "entity_added":
    case "entity_removed": {
      const old = before.entities[change.id];
      if (!old) return { type: "entity_removed", id: change.id };
      return { type: "entity_added", id: change.id, kind: old.kind, props: old.props };
    }
    case "props_changed": {
      const old = before.entities[change.id]?.props ?? {};
      // A null takes the prop away
      const props = Object.fromEntries(Object.keys(change.props).map((name) => [name, old[name] ?? null]));
      return { type: "props_changed", id: change.id, props };
    }
    case "batch": {
      const changes: Change[] = [];
      let state = before;
      for (const each of change.changes) {
        changes.unshift(invert(state, each));
        state = applyChange(state, each);
      }
      return { type: "batch", changes };
    }
    case "state_replaced":
      return { type: "state_replaced", state: before };
  }
}
