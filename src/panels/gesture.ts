import { useEffect, useMemo } from "react";
import type { DocumentStore } from "../model/store";

export interface Gesture {
  readonly isOpen: boolean;
  start(): void;
  stop(): void;
}

/** For something held down, so that all it does is one step to undo. Starting or stopping twice does no harm, and it
 *  stops if the component goes. */
export function useGesture(store: DocumentStore): Gesture {
  const gesture = useMemo(() => createGesture(store), [store]);
  useEffect(() => gesture.stop, [gesture]);
  return gesture;
}

function createGesture(store: DocumentStore): Gesture {
  let isOpen = false;
  return {
    get isOpen() { return isOpen; },
    start() {
      if (isOpen) return;
      isOpen = true;
      store.beginGesture();
    },
    stop() {
      if (!isOpen) return;
      isOpen = false;
      store.endGesture();
    },
  };
}
