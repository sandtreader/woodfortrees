import { useRef, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { modules, type ModuleDefinition } from "../engine";
import type { Point } from "../model/document";
import { Grip, useFloating } from "./floating";
import "./panels.css";

export interface PaletteProps {
  /** Clicked, or chosen with the keyboard. */
  onAdd: (type: string) => void;
  /** Dragged off, and let go at this point in the window. */
  onDrop: (type: string, x: number, y: number) => void;
}

const HOME = { x: 10, y: 10 };
/** An area with less width than this has no room for the whole palette, in px. As in panels.css. */
const NARROW = 640;
/** How far to move before it is a drag and not a click, in px. */
const DRAG = 5;

const choices = modules.filter((m) => m.type !== "graph");
const groups = [...new Set(choices.map((m) => m.group))];

/** Every module that can be added, in its group. */
export function Palette(props: PaletteProps) {
  const { ref, style, grip, area } = useFloating("wft.palette", HOME);
  const [folded, setFolded] = useState<boolean>();
  const isFolded = folded ?? (area !== undefined && area.width < NARROW);
  return (
    <section className="panel palette" ref={ref} style={style} aria-label="Modules">
      <header>
        <Grip {...grip} />
        <button type="button" className="palette-fold" aria-expanded={!isFolded} onClick={() => setFolded(!isFolded)}>
          Modules
          <svg width="10" height="6" viewBox="0 0 10 6" aria-hidden="true">
            <path d={isFolded ? "M1 1 L5 5 L9 1" : "M1 5 L5 1 L9 5"} />
          </svg>
        </button>
      </header>
      {!isFolded && (
        <div className="palette-groups">
          {groups.map((group) => (
            <section key={group}>
              <h3>{group}</h3>
              <div className="palette-modules">
                {choices.filter((m) => m.group === group).map((m) => <ModuleButton key={m.type} module={m} {...props} />)}
              </div>
            </section>
          ))}
        </div>
      )}
    </section>
  );
}

function ModuleButton({ module: { type, name, description }, onAdd, onDrop }: PaletteProps & { module: ModuleDefinition }) {
  const start = useRef<Point>(undefined);
  const dragged = useRef(false);
  const [ghost, setGhost] = useState<Point>();

  function onPointerDown(e: PointerEvent<HTMLButtonElement>) {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { x: e.clientX, y: e.clientY };
    dragged.current = false;
  }
  function onPointerMove({ clientX: x, clientY: y }: PointerEvent) {
    if (!start.current) return;
    if (Math.hypot(x - start.current.x, y - start.current.y) >= DRAG) dragged.current = true;
    if (dragged.current) setGhost({ x, y });
  }
  function letGo() {
    start.current = undefined;
    setGhost(undefined);
  }

  return (
    <>
      <button
        type="button" title={description}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerCancel={letGo}
        onPointerUp={(e) => {
          if (start.current && dragged.current) onDrop(type, e.clientX, e.clientY);
          letGo();
        }}
        // The end of a drag is a click too, but one from the keyboard has no detail
        onClick={(e) => { if (!e.detail || !dragged.current) onAdd(type); }}
      >
        {name}
      </button>
      {ghost && createPortal(
        <div className="palette-ghost" style={{ left: ghost.x, top: ghost.y }}>{name}</div>,
        document.body,
      )}
    </>
  );
}
