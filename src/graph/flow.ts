// The graph as ReactFlow wants it.

import { Position, type Edge, type Node, type NodeHandle } from "@xyflow/react";
import { useMemo, useRef } from "react";
import { curveStyle } from "../chart/style";
import { modules, type GraphEdge, type NodeResult, type PortDefinition } from "../engine";
import type { Catalogue } from "../model/catalogue";
import type { PlacedGraph, PlacedNode } from "../model/document";
import { NODE } from "../model/layout";
import { curvesByWire, type Curve } from "./curves";
import { issueText, nodeText, problemsOf, slopeText } from "./text";

export type FlowNode = Node<{
  title: string;
  detail: string;
  problem?: { severity: "error" | "warning"; text: string };
  hasInput: boolean;
  hasOutput: boolean;
}, "module">;

export type FlowWire = Edge<{
  isOff: boolean;
  /** Has the buttons. */
  isAlone: boolean;
  /** That of the one curve it carries. */
  look?: ReturnType<typeof curveStyle>;
}, "wire">;

/** What ReactFlow draws. A node or wire is the same object as last time if nothing about it has changed. */
export function useFlow(
  graph: PlacedGraph, results: Map<string, NodeResult>, catalogue: Catalogue, selected: ReadonlySet<string>,
): { nodes: FlowNode[]; wires: FlowWire[] } {
  const nodes = useMemo(
    () => graph.nodes.map((n) => flowNode(n, results.get(n.id), catalogue, selected.has(n.id))),
    [graph, results, catalogue, selected],
  );
  const wires = useMemo(() => {
    const titles = new Map(graph.nodes.map((n) => [n.id, nodeText(n, catalogue).title]));
    const curves = curvesByWire(graph, results);
    const isShared = [...curves.values()].flat().length > 1;
    return graph.edges.map((e) => flowWire(e, titles, isShared ? curves.get(e.id) : undefined, selected));
  }, [graph, results, catalogue, selected]);
  return { nodes: useSame(nodes), wires: useSame(wires) };
}

function useSame<T extends { id: string }>(items: T[]): T[] {
  const last = useRef(new Map<string, T>());
  return useMemo(() => {
    const same = items.map((item) => {
      const old = last.current.get(item.id);
      return old && JSON.stringify(old) === JSON.stringify(item) ? old : item;
    });
    last.current = new Map(same.map((item) => [item.id, item]));
    return same;
  }, [items]);
}

/** One that we don't know may have both, so that its wires can be drawn. */
export function hasPort(type: string, direction: PortDefinition["direction"]): boolean {
  return modules.find((m) => m.type === type)?.ports.some((p) => p.direction === direction) ?? true;
}

function flowNode(node: PlacedNode, result: NodeResult | undefined, catalogue: Catalogue, selected: boolean): FlowNode {
  const text = nodeText(node, catalogue);
  const detail = slopeText(node, result) || text.detail;
  const issues = problemsOf(result);
  const problem: FlowNode["data"]["problem"] = issues.length ? {
    severity: issues.some((i) => i.severity === "error") ? "error" : "warning",
    text: issues.map(issueText).join("\n"),
  } : undefined;
  const hasInput = hasPort(node.type, "input");
  const hasOutput = hasPort(node.type, "output");
  return {
    id: node.id,
    type: "module",
    position: node.position,
    selected,
    // ReactFlow hides a node until it is measured, and its wires until it has found the handles, so say all that now
    ...NODE,
    measured: NODE,
    handles: [...(hasInput ? [handle("target")] : []), ...(hasOutput ? [handle("source")] : [])],
    ariaLabel: [text.title, detail, problem && `${problem.severity}: ${problem.text}`].filter(Boolean).join(", "),
    data: { title: text.title, detail, problem, hasInput, hasOutput },
  };
}

/** As in graph.css, in px. */
const HANDLE = 10;

/** Centred on the node's left or right edge. */
function handle(type: "source" | "target"): NodeHandle {
  const x = (type === "source" ? NODE.width : 0) - HANDLE / 2;
  const position = type === "source" ? Position.Right : Position.Left;
  return { id: null, type, position, x, y: (NODE.height - HANDLE) / 2, width: HANDLE, height: HANDLE };
}

function flowWire(
  { id, source, target, disabled }: GraphEdge,
  titles: Map<string, string>,
  curves: Curve[] | undefined,
  selected: ReadonlySet<string>,
): FlowWire {
  const isOff = disabled === true;
  return {
    id,
    type: "wire",
    source,
    target,
    selected: selected.has(id),
    ariaLabel: `Wire from ${titles.get(source)} to ${titles.get(target)}${isOff ? ", off" : ""}`,
    data: {
      isOff,
      isAlone: selected.size === 1 && selected.has(id),
      look: curves?.length === 1 ? curveStyle(curves[0]!.n) : undefined,
    },
  };
}
