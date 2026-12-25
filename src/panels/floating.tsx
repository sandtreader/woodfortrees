// A panel that floats over the canvas and is dragged by a grip. Where it is left is kept in the browser. After Delinya's.

import { useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import type { Point } from "../model/document";

interface Size {
  width: number;
  height: number;
}

/** Between a panel and the edge of its area, in px. */
const MARGIN = 8;

/** Put `ref` and `style` on the panel, which must be placed absolutely, and `grip` on a <Grip>. */
export function useFloating(key: string, home: Point) {
  const ref = useRef<HTMLElement>(null);
  // Where it was put. It is shown inside its area, so making the window small and then large again brings it back.
  const [place, setPlace] = useState(() => readPlace(key) ?? home);
  const [bounds, setBounds] = useState<{ panel: Size; area: Size }>();
  const hold = useRef<{ dx: number; dy: number }>(undefined);
  const shown = bounds ? keepInside(place, bounds.panel, bounds.area) : place;

  useLayoutEffect(() => {
    const panel = ref.current!;
    const area = panel.parentElement!;
    const measure = () => setBounds({
      panel: { width: panel.offsetWidth, height: panel.offsetHeight },
      area: { width: area.clientWidth, height: area.clientHeight },
    });
    const observer = new ResizeObserver(measure);
    observer.observe(panel);
    observer.observe(area);
    measure();
    return () => observer.disconnect();
  }, []);

  const letGo = () => {
    if (hold.current) keepPlace(key, shown);
    hold.current = undefined;
  };
  const grip = {
    onPointerDown(e: PointerEvent<HTMLElement>) {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      hold.current = { dx: e.clientX - shown.x, dy: e.clientY - shown.y };
    },
    onPointerMove(e: PointerEvent<HTMLElement>) {
      if (!hold.current || !bounds) return;
      const { dx, dy } = hold.current;
      setPlace(keepInside({ x: e.clientX - dx, y: e.clientY - dy }, bounds.panel, bounds.area));
    },
    onPointerUp: letGo,
    onPointerCancel: letGo,
  };

  return { ref, style: { left: shown.x, top: shown.y }, grip, area: bounds?.area };
}

/** What to drag a panel by: a few dots. */
export function Grip(props: ReturnType<typeof useFloating>["grip"]) {
  return (
    <div className="grip" title="Drag to move" {...props}>
      <svg width="6" height="14" viewBox="0 0 6 14" aria-hidden="true">
        {[2, 7, 12].flatMap((y) => [1.5, 4.5].map((x) => <circle key={`${x},${y}`} cx={x} cy={y} r="1" />))}
      </svg>
    </div>
  );
}

/** If it can't fit, its top left corner still does, so that the grip can be reached. */
function keepInside({ x, y }: Point, panel: Size, area: Size): Point {
  const clamp = (at: number, room: number) => Math.max(MARGIN, Math.min(at, room - MARGIN));
  return { x: clamp(x, area.width - panel.width), y: clamp(y, area.height - panel.height) };
}

// The browser may not let us keep anything, which doesn't matter

function readPlace(key: string): Point | undefined {
  try {
    const { x, y } = JSON.parse(localStorage.getItem(key)!);
    return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : undefined;
  } catch {
    return undefined;
  }
}

function keepPlace(key: string, { x, y }: Point): void {
  try {
    localStorage.setItem(key, JSON.stringify({ x, y }));
  } catch {}
}
