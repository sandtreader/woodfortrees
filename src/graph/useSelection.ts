import { useState } from "react";
import type { DocumentStore } from "../model/store";

/** The ids of the nodes and wires that are selected. */
export function useSelection(store: DocumentStore) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  return {
    selected,
    select: (ids: string[]) => setSelected(new Set(ids)),
    /** Takes what ReactFlow says has changed. */
    followSelection(changes: { id: string; selected: boolean }[]) {
      if (!changes.length) return;
      setSelected((old) => {
        // Without what has gone, which would otherwise be selected again by an undo
        const next = new Set([...old].filter((id) => store.state.entities[id]));
        for (const { id, selected } of changes) {
          if (selected) next.add(id);
          else next.delete(id);
        }
        return next;
      });
    },
  };
}
