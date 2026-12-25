export interface Sides {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Round whatever is in view, in px. */
const MARGIN = 24;
/** A panel is ignored if there would be less room than this without it, in px. */
const LEAST = { across: 320, down: 40 };

/** How much to leave at each side of an area, in px, so that what is between isn't under the panels. Each panel takes
 *  a strip from whichever side loses the smallest part of the area. */
export function roomAround(area: Sides, panels: Sides[]): Sides {
  const width = area.right - area.left;
  const height = area.bottom - area.top;
  const room = { left: MARGIN, top: MARGIN, right: MARGIN, bottom: MARGIN };
  for (const panel of panels) {
    const strips = [
      { side: "left", size: panel.right - area.left, of: width },
      { side: "right", size: area.right - panel.left, of: width },
      { side: "top", size: panel.bottom - area.top, of: height },
      { side: "bottom", size: area.bottom - panel.top, of: height },
    ] as const;
    const { side, size, of } = strips.reduce((best, strip) => (strip.size / strip.of < best.size / best.of ? strip : best));
    const after = { ...room, [side]: Math.max(room[side], size + MARGIN) };
    const isAcross = side === "left" || side === "right";
    const left = isAcross ? width - after.left - after.right : height - after.top - after.bottom;
    if (left >= (isAcross ? LEAST.across : LEAST.down)) room[side] = after[side];
  }
  return room;
}

/** From the right edge to the far side of the Inspector, as in panels.css, in px. */
const INSPECTOR = 270;
/** Nodes any smaller than this are hard to read. */
const READABLE = 0.7;

/** Whether nodes of this size in all can be made to fit in what is left, and still be read. */
export function isReadable(area: Sides, room: Sides, nodes: { width: number; height: number }): boolean {
  return area.right - area.left - room.left - room.right >= nodes.width * READABLE
    && area.bottom - area.top - room.top - room.bottom >= nodes.height * READABLE;
}

/** The room to leave round everything, with nodes of this size in all. Leaves room for the Inspector even if it isn't
 *  there, as it opens with the first click, unless that would make the nodes too small. */
export function roomToFit(area: Sides, panels: Sides[], nodes: { width: number; height: number }): Sides {
  const inspector = { left: area.right - INSPECTOR, top: area.top, right: area.right, bottom: area.bottom };
  const room = roomAround(area, [...panels, inspector]);
  return isReadable(area, room, { ...nodes, height: 0 }) ? room : roomAround(area, panels);
}

/** How far to move something of this size that is at `start`, so that it is between two places. */
export function shiftBetween(start: number, size: number, from: number, to: number): number {
  if (start < from) return from - start;
  return Math.max(from - start, Math.min(0, to - size - start));
}
