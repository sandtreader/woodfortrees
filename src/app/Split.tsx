import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";

/** The least height of each part, in px. */
const LEAST = 160;
const KEY = "wft.split";
const HOME = 0.55;

/** One part above another, with a divider between them to drag. Where it is left is kept in the browser. Without a
 *  lower part, the upper one has all the room. */
export function Split({ upper, lower }: { upper: ReactNode; lower?: ReactNode }) {
  const [share, setShare] = useState(readShare);
  const box = useRef<HTMLDivElement>(null);

  function moveTo(y: number) {
    const { top, height } = box.current!.getBoundingClientRect();
    const next = shareAt(y - top, height);
    setShare(next);
    keepShare(next);
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) moveTo(e.clientY);
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const by = { ArrowUp: -20, ArrowDown: 20 }[e.key];
    if (!by) return;
    e.preventDefault();
    const { top, height } = e.currentTarget.getBoundingClientRect();
    moveTo(top + height / 2 + by);
  }

  return (
    <div className="split" ref={box}>
      <div className="split-part" style={{ flexGrow: lower ? share : 1 }}>{upper}</div>
      {lower && (
        <>
          <div
            className="divider" role="separator" tabIndex={0} aria-label="Height of the chart" aria-orientation="horizontal"
            aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)}
            onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
            onPointerMove={onPointerMove} onKeyDown={onKeyDown} onDoubleClick={() => { setShare(HOME); keepShare(HOME); }}
          />
          <div className="split-part" style={{ flexGrow: 1 - share }}>{lower}</div>
        </>
      )}
    </div>
  );
}

/** The upper part's share, with the divider so many px down. */
export function shareAt(y: number, height: number): number {
  if (height < 2 * LEAST) return 0.5;
  return Math.min(Math.max(y, LEAST), height - LEAST) / height;
}

// The browser may not let us keep anything, which doesn't matter

function readShare(): number {
  try {
    const share = Number(localStorage.getItem(KEY));
    return share > 0 && share < 1 ? share : HOME;
  } catch {
    return HOME;
  }
}

function keepShare(share: number): void {
  try {
    localStorage.setItem(KEY, String(share));
  } catch {}
}
