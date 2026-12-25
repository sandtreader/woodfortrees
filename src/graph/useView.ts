import { useReactFlow } from "@xyflow/react";
import type { RefObject } from "react";
import type { Point } from "../model/document";
import { NODE } from "../model/layout";
import { isReadable, roomAround, roomToFit, shiftBetween } from "./room";

export const MIN_ZOOM = 0.2;
/** Long enough to see where everything went, in ms. */
const MOVE = { duration: 200 };

/** Ways to move the view, keeping clear of the panels in the editor. */
export function useView(editor: RefObject<HTMLElement | null>) {
  const { fitView, getNodes, getNodesBounds, getViewport, setViewport } = useReactFlow();

  function measure() {
    const area = editor.current!.getBoundingClientRect();
    // There may not be room to keep clear of both, and the Inspector is the larger on a phone
    const panels = [".inspector", ".palette"]
      .flatMap((name) => editor.current!.querySelector(name) ?? [])
      .map((panel) => panel.getBoundingClientRect());
    return { area, panels, room: roomAround(area, panels) };
  }

  /** How far to move so that the node at this position is clear, in px. */
  function shiftFor({ x, y }: Point) {
    const { area, room } = measure();
    const view = getViewport();
    return {
      dx: shiftBetween(view.x + x * view.zoom, NODE.width * view.zoom, room.left, area.width - room.right),
      dy: shiftBetween(view.y + y * view.zoom, NODE.height * view.zoom, room.top, area.height - room.bottom),
    };
  }

  /** Brings everything into view. */
  function fit(options = {}) {
    const { area, panels } = measure();
    const padding = roomToFit(area, panels, getNodesBounds(getNodes()));
    void fitView({ padding, minZoom: MIN_ZOOM, maxZoom: 1, ...options });
  }

  /** Moves only as far as it must to show the node at this position. */
  function show(position: Point) {
    const { dx, dy } = shiftFor(position);
    const { x, y, zoom } = getViewport();
    if (dx || dy) void setViewport({ x: x + dx, y: y + dy, zoom }, MOVE);
  }

  return {
    fit: () => fit(),
    show,
    /** Does nothing if the node is in view already. Otherwise shows everything, or just the node if everything would be
     *  too small. */
    showNew(position: Point) {
      const { dx, dy } = shiftFor(position);
      if (!dx && !dy) return;
      const { area, room } = measure();
      if (isReadable(area, room, getNodesBounds(getNodes()))) fit(MOVE);
      else show(position);
    },
  };
}
