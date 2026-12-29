import { Background, BackgroundVariant, ReactFlow, ReactFlowProvider, useReactFlow } from "@xyflow/react";
import "@xyflow/react/style.css";
import type { Change } from "@sandtreader/collab/protocol";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { ColumnEditor } from "../columns/ColumnEditor";
import type { NodeResult } from "../engine";
import type { Catalogue } from "../model/catalogue";
import type { PlacedGraph } from "../model/document";
import { addBeside, addNode, canConnect, connect, duplicate, insertOnWire, reconnect, remove, tidy } from "../model/edits";
import { NODE } from "../model/layout";
import type { DocumentStore } from "../model/store";
import { Inspector } from "../panels/Inspector";
import { Palette } from "../panels/Palette";
import { useFlow } from "./flow";
import "./graph.css";
import { ModuleNode } from "./ModuleNode";
import { hasPort } from "./ports";
import { useMoves } from "./useMoves";
import { useSelection } from "./useSelection";
import { useShortcuts } from "./useShortcuts";
import { MIN_ZOOM, useView } from "./useView";
import { StoreContext, Wire } from "./Wire";

export interface EditorProps {
  store: DocumentStore;
  /** What is in the store now. */
  graph: PlacedGraph;
  catalogue: Catalogue;
  /** Of every node. */
  results: Map<string, NodeResult>;
}

type Style = "graph" | "table";
const KEY = "wft.editor";

const nodeTypes = { module: ModuleNode };
const edgeTypes = { wire: Wire };
const labels = {
  "node.a11yDescription.default":
    "Press Enter or Space to select this. The arrow keys then move it, Delete removes it, and Escape lets it go.",
  "edge.a11yDescription.default": "Press Enter or Space to select this wire. Delete then removes it, and Escape lets it go.",
};

/** The node graph, or a table instead for those who chose that. Fills its parent. */
export function Editor(props: EditorProps) {
  const [style, setStyle] = useState(readStyle);
  function change(next: Style) {
    setStyle(next);
    keepStyle(next);
  }
  if (style === "table") return <ColumnEditor {...props} onGraphical={() => change("graph")} />;
  return (
    <ReactFlowProvider>
      <StoreContext value={props.store}>
        <Canvas {...props} onTable={() => change("table")} />
      </StoreContext>
    </ReactFlowProvider>
  );
}

/** The nodes and wires, with the palette and Inspector floating over them. */
function Canvas({ store, graph, catalogue, results, onTable }: EditorProps & { onTable: () => void }) {
  const editor = useRef<HTMLDivElement>(null);
  const { screenToFlowPosition } = useReactFlow();
  const view = useView(editor);
  const { selected, select, followSelection } = useSelection(store);
  const { nodes, wires } = useFlow(graph, results, catalogue, selected);
  const { followMoves, handlers } = useMoves(store);
  const selectedNodes = graph.nodes.filter((n) => selected.has(n.id));
  const selectedWires = graph.edges.filter((e) => selected.has(e.id));
  const onlyNode = selectedNodes.length === 1 ? selectedNodes[0] : undefined;
  const onlyWire = selectedWires.length === 1 && !selectedNodes.length ? selectedWires[0] : undefined;

  function commit(change: Change | undefined) {
    if (change) store.commit(change);
  }

  /** What to do about the view once the graph that is on its way has been drawn. */
  const next = useRef<(now: PlacedGraph) => void>(undefined);
  useEffect(() => {
    next.current?.(graph);
    next.current = undefined;
  }, [graph]);

  function showNew(ids: string[]) {
    select(ids);
    next.current = (now) => {
      const node = now.nodes.find((n) => n.id === ids[0]);
      if (node) view.showNew(node.position);
    };
  }
  function addFromPalette(type: string) {
    const canInsert = onlyWire && hasPort(type, "input");
    const { change, id } = canInsert
      ? insertOnWire(store.state, type, onlyWire.id)
      : addBeside(store.state, type, onlyNode?.id);
    commit(change);
    showNew([id]);
  }
  function dropFromPalette(type: string, x: number, y: number) {
    const at = whatIsAt(editor.current!, x, y);
    if (!at) return;
    const centre = screenToFlowPosition({ x, y });
    const position = { x: Math.round(centre.x - NODE.width / 2), y: Math.round(centre.y - NODE.height / 2) };
    const canInsert = at.wire !== undefined && hasPort(type, "input") && hasPort(type, "output");
    const { change, id } = canInsert
      ? insertOnWire(store.state, type, at.wire!, position)
      : addNode(store.state, type, position);
    commit(change);
    select([id]);
  }

  function tidyUp() {
    const change = tidy(store.state);
    if (!change) return view.fit();
    next.current = view.fit;
    store.commit(change);
  }

  useShortcuts({
    remove: () => commit(remove(store.state, [...selected])),
    undo: store.undo,
    redo: store.redo,
    duplicate() {
      const copies = duplicate(store.state, selectedNodes.map((n) => n.id));
      if (!copies) return;
      commit(copies.change);
      showNew(copies.ids);
    },
    selectAll: () => select([...graph.nodes, ...graph.edges].map((item) => item.id)),
    selectNone: () => select([]),
  });

  return (
    <div className="editor" ref={editor} onPointerDownCapture={leaveField}>
      <ReactFlow
        nodes={nodes} edges={wires} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
        aria-label="Node graph" ariaLabelConfig={labels}
        onInit={view.fit} minZoom={MIN_ZOOM}
        onNodesChange={(changes) => {
          followSelection(changes.getByType("select"));
          followMoves(changes);
        }}
        onEdgesChange={(changes) => followSelection(changes.getByType("select"))}
        // Its Inspector may have opened on top of it, once that is drawn
        onNodeClick={(_, node) => requestAnimationFrame(() => view.show(node.position))}
        nodeDragThreshold={3} connectionRadius={36} deleteKeyCode={null}
        isValidConnection={({ source, target }) => canConnect(store.state, source, target)}
        onConnect={({ source, target }) => commit(connect(store.state, source, target))}
        onReconnect={(wire, { source, target }) => commit(reconnect(store.state, wire.id, source, target))}
        {...handlers}
      >
        <Background variant={BackgroundVariant.Lines} gap={24} />
      </ReactFlow>
      <div className="editor-tools">
        <button type="button" title="Edit in a table, as on the old site" onClick={onTable}>Old style</button>
        <button type="button" title="Show everything" onClick={view.fit}>Fit</button>
        <button type="button" title="Put the nodes in order" onClick={tidyUp}>Tidy</button>
      </div>
      <Palette onAdd={addFromPalette} onDrop={dropFromPalette} />
      {onlyNode && (
        <Inspector
          key={onlyNode.id} node={onlyNode} graph={graph} store={store} catalogue={catalogue} results={results}
          onSelect={showNew}
        />
      )}
    </div>
  );
}

/** Finishes what is being typed. Otherwise touching a node could take its Inspector away first. */
function leaveField(e: PointerEvent) {
  const field = document.activeElement;
  if (field instanceof HTMLInputElement && field !== e.target) field.blur();
}

/** Undefined if this point in the window isn't on the canvas, but on a panel, say. */
function whatIsAt(editor: HTMLElement, x: number, y: number): { wire?: string } | undefined {
  const canvas = editor.querySelector(".react-flow")!;
  const elements = document.elementsFromPoint(x, y);
  if (!elements[0] || !canvas.contains(elements[0])) return undefined;
  // A node hides the wires that go under it
  const hits = elements.map((el) => el.closest<HTMLElement | SVGElement>(".react-flow__node, .react-flow__edge"));
  const hit = hits.find((el) => el);
  return { wire: hit?.classList.contains("react-flow__edge") ? hit.dataset.id : undefined };
}

// The browser may not let us keep anything, which doesn't matter

function readStyle(): Style {
  try {
    return localStorage.getItem(KEY) === "table" ? "table" : "graph";
  } catch {
    return "graph";
  }
}

function keepStyle(style: Style): void {
  try {
    localStorage.setItem(KEY, style);
  } catch {}
}
