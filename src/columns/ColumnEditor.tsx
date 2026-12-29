import { useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { MOST_CURVES, type NodeResult } from "../engine";
import { curvesByWire } from "../graph/curves";
import { useShortcuts } from "../graph/useShortcuts";
import type { Catalogue } from "../model/catalogue";
import { readColumns, writeColumns, type Column } from "../model/columns";
import { readDocument, type PlacedGraph } from "../model/document";
import type { DocumentStore } from "../model/store";
import { Issues } from "../panels/Issues";
import "./columns.css";
import { Series } from "./Series";

export interface ColumnEditorProps {
  store: DocumentStore;
  /** What is in the store now. */
  graph: PlacedGraph;
  catalogue: Catalogue;
  /** Of every node. */
  results: Map<string, NodeResult>;
  /** Called to go back to the node graph. */
  onGraphical: () => void;
}

const BLANK: Column = { steps: [] };

/** The graph as a table, as on the old site: a column for each curve. Fills its parent. */
export function ColumnEditor({ onGraphical, ...props }: ColumnEditorProps) {
  const { store, graph, results } = props;
  const table = useRef<HTMLDivElement>(null);
  const read = useMemo(() => readColumns(graph), [graph]);
  // The graph has nothing of a new series until something is chosen in it
  const [adding, setAdding] = useState(false);
  useShortcuts({ undo: store.undo, redo: store.redo });

  const graphical = <button type="button" title="Edit as a graph of nodes and wires" onClick={onGraphical}>Graphical</button>;
  if (!read) {
    return (
      <div className="column-editor">
        <p className="column-table">There are too many series to show in a table.</p>
        <div className="column-bar">{graphical}</div>
      </div>
    );
  }

  const { columns, loose } = read;
  const shown = adding || !columns.length ? [...columns, BLANK] : columns;
  const curves = curveNumbers(columns, graph, results);
  const issues = graph.nodes.filter((n) => n.type === "graph").flatMap((n) => results.get(n.id)?.issues ?? []);

  function commit(changed: Column[]) {
    const change = writeColumns(store.state, changed);
    if (change) store.commit(change);
  }

  /** Reads the columns again, as one key can make two changes: finishing what was typed, and then a step up from that. */
  function edit(at: number, change: (column: Column) => Column) {
    const now = readColumns(readDocument(store.state))?.columns;
    if (!now) return;
    const changed = change(now[at] ?? BLANK);
    const isBlank = !changed.source && !changed.steps.length;
    commit([...now.slice(0, at), ...(isBlank ? [] : [changed]), ...now.slice(at + 1)]);
    if (isBlank || at >= now.length) setAdding(isBlank);
  }

  // What was clicked may go, and the focus with it, so these put the focus on a series once it is drawn

  function add() {
    flushSync(() => setAdding(true));
    focusSeries(columns.length);
  }
  function erase(at: number) {
    flushSync(() => {
      if (at < columns.length) commit(columns.filter((_, i) => i !== at));
      else setAdding(false);
    });
    focusSeries(Math.min(at, shown.length - 2));
  }
  function turnOn(at: number) {
    flushSync(() => edit(at, ({ off, ...column }) => column));
    focusSeries(at);
  }
  /** Not its first list, as a phone might open that. */
  function focusSeries(at: number) {
    table.current?.querySelectorAll<HTMLElement>(".column")[at]?.focus();
  }

  return (
    <div className="column-editor">
      <div className="column-table" ref={table}>
        {shown.map((column, i) => (
          <Series
            // By place, so that a list keeps the focus after a choice in it, even if that makes new nodes
            key={i} {...props} n={i + 1} column={column} curve={curves[i]}
            onChange={(change) => edit(i, change)}
            onTurnOn={() => turnOn(i)}
            onDelete={shown.length > 1 ? () => erase(i) : undefined}
          />
        ))}
      </div>
      {(loose || issues.length > 0) && (
        <div className="column-notes">
          {loose && <p>Some modules aren't wired to the graph, so they aren't shown here.</p>}
          <Issues issues={issues} />
        </div>
      )}
      <div className="column-bar">
        <button type="button" disabled={columns.length >= MOST_CURVES} onClick={add}>Add series</button>
        {graphical}
      </div>
    </div>
  );
}

/** Which curve each column is, or undefined if it isn't drawn or that isn't clear. */
function curveNumbers(columns: Column[], graph: PlacedGraph, results: Map<string, NodeResult>): (number | undefined)[] {
  const curves = curvesByWire(graph, results);
  return columns.map(({ wire, off }, at) => {
    if (wire === undefined || off) return undefined;
    // A wire can bring several, but if some went missing on the way there is no telling which
    const sharing = columns.flatMap((c, i) => (c.wire === wire && !c.off ? i : []));
    const drawn = curves.get(wire) ?? [];
    return drawn.length === sharing.length ? drawn[sharing.indexOf(at)]!.n : undefined;
  });
}
