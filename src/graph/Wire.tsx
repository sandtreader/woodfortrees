import { BaseEdge, EdgeToolbar, getBezierPath, type EdgeProps } from "@xyflow/react";
import { createContext, memo, useContext, type MouseEvent } from "react";
import { remove, setDisabled } from "../model/edits";
import type { DocumentStore } from "../model/store";
import type { FlowWire } from "./flow";

/** For the buttons on the wires, as ReactFlow draws them and not the Editor. */
export const StoreContext = createContext<DocumentStore | undefined>(undefined);

export const Wire = memo(function Wire({ id, data, ...ends }: EdgeProps<FlowWire>) {
  const store = useContext(StoreContext)!;
  const [path, x, y] = getBezierPath(ends);
  const { isOff, isAlone, look } = data!;

  function erase() {
    const change = remove(store.state, [id]);
    if (change) store.commit(change);
  }
  /** The second click of a double click on the wire falls on the buttons that the first brought up. */
  function ignoreSecond(e: MouseEvent) {
    if (e.detail > 1) e.stopPropagation();
  }

  return (
    <>
      <BaseEdge path={path} className={isOff ? "wire is-off" : "wire"} style={look} interactionWidth={24} />
      <EdgeToolbar edgeId={id} x={x} y={y} isVisible={isAlone}>
        <div className="wire-tools nodrag nopan" onClickCapture={ignoreSecond} onClick={(e) => e.stopPropagation()}>
          <button type="button" title={isOff ? "Switch on" : "Switch off"} onClick={() => store.commit(setDisabled(id, !isOff))}>
            {isOff ? "On" : "Off"}
          </button>
          <button type="button" aria-label="Delete" title="Delete" onClick={erase}>×</button>
        </div>
      </EdgeToolbar>
    </>
  );
});
