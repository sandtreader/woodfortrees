import type { NodeChangeset } from "@xyflow/react";
import { useRef, type KeyboardEvent } from "react";
import type { Point } from "../model/document";
import { move } from "../model/edits";
import type { DocumentStore } from "../model/store";
import { useGesture } from "../panels/gesture";
import type { FlowNode } from "./flow";

/** Handlers for moving nodes, by dragging them or with the arrow keys. Each drag, or press of a key, is one step to
 *  undo. */
export function useMoves(store: DocumentStore) {
  const gesture = useGesture(store);
  const isDrag = useRef(false);
  function startDrag() {
    isDrag.current = true;
    gesture.start();
  }
  function stopDrag() {
    isDrag.current = false;
    gesture.stop();
  }
  function stopKey() {
    if (!isDrag.current) gesture.stop();
  }

  return {
    followMoves(changes: NodeChangeset<FlowNode>) {
      const moves = changes.getByType("position");
      const positions = new Map<string, Point>();
      for (const { id, position } of moves) {
        if (!position || !store.state.entities[id]) continue;
        positions.set(id, { x: Math.round(position.x), y: Math.round(position.y) });
      }
      // ReactFlow may send old positions when a second finger stops a drag before it starts
      if (gesture.isOpen && positions.size) store.commit(move(positions));
      // Nor does it call onNodeDragStop if a second finger ends one
      if (isDrag.current && moves.some((m) => m.dragging === false)) stopDrag();
    },
    handlers: {
      onNodeDragStart: startDrag,
      onNodeDragStop: stopDrag,
      onSelectionDragStart: startDrag,
      onSelectionDragStop: stopDrag,
      onKeyDownCapture: (e: KeyboardEvent) => { if (isArrow(e)) gesture.start(); },
      onKeyUp: (e: KeyboardEvent) => { if (isArrow(e)) stopKey(); },
      onBlur: stopKey,
    },
  };
}

const isArrow = (e: KeyboardEvent) => e.key.startsWith("Arrow");
