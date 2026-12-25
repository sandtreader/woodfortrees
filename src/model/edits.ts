// What each edit does to the document. Nothing here changes it: each returns the change for the store to make, or
// undefined if there is nothing to do.

import type { Change, DocState, Props } from "@sandtreader/collab/protocol";
import { modules, type GraphEdge, type ParamValue, type PortDefinition } from "../engine";
import { PARAM, readDocument, toDocument, wiresInto, type PlacedGraph, type PlacedNode, type Point } from "./document";
import { arrange, NODE, sortNodes, SPACING } from "./layout";

export interface Added {
  change: Change;
  /** The new node. */
  id: string;
}

/** A new module, not wired to anything. */
export function addNode(state: DocState, type: string, position: Point): Added {
  const graph = readDocument(state);
  const node = newNode(type, position);
  return added(graph, withNode(graph, node), node);
}

/** A new module, wired in next to another: after it, taking over its wires out. Next to the Graph, or to nothing, it
 *  goes just before the Graph instead, taking over the wires in. A source, which has nothing before it, feeds the
 *  other, or the Graph if the other is a source too. Whatever is after it moves along to make room. */
export function addBeside(state: DocState, type: string, beside?: string): Added {
  const graph = readDocument(state);
  const other = graph.nodes.find((n) => n.id === beside);
  const isSource = !hasPort(type, "input");
  if (!isSource && hasPort(other?.type, "output")) {
    return addAfter(graph, type, other!, graph.edges.filter((e) => e.source === other!.id));
  }
  const target = isSource && hasPort(other?.type, "input") ? other : graph.nodes.find((n) => n.type === "graph");
  if (!target) return addWithRoom(graph, newNode(type, { x: 0, y: 0 }), graph.edges);
  return isSource ? addSource(graph, type, target) : addBefore(graph, type, target);
}

/** A new module in the middle of a wire: at `position` if given and far enough from the wire's source, otherwise next to
 *  that. Room is made for it. */
export function insertOnWire(state: DocState, type: string, wire: string, position?: Point): Added {
  const graph = readDocument(state);
  const old = graph.edges.find((e) => e.id === wire);
  if (!old || !hasPort(type, "input") || !hasPort(type, "output")) {
    return position ? addNode(state, type, position) : addBeside(state, type, old?.target);
  }
  const source = graph.nodes.find((n) => n.id === old.source)!;
  return addAfter(graph, type, source, [old], position);
}

/** Takes away nodes and wires, but never the Graph. What fed a node that goes now feeds what it fed, in its place. */
export function remove(state: DocState, ids: string[]): Change | undefined {
  const graph = readDocument(state);
  const going = new Set(ids);
  let left: PlacedGraph = { ...graph, edges: graph.edges.filter((e) => !going.has(e.id)) };
  for (const { id, type } of graph.nodes) if (going.has(id) && type !== "graph") left = removeNode(left, id);
  return difference(graph, left);
}

/** Whether a wire can go from one node to another: not if there is one already, or if it would make a loop. */
export function canConnect(state: DocState, source: string, target: string): boolean {
  return canJoin(readDocument(state), source, target);
}

/** A new wire, last into its target. */
export function connect(state: DocState, source: string, target: string): Change | undefined {
  const graph = readDocument(state);
  return canJoin(graph, source, target) ? difference(graph, withWire(graph, source, target)) : undefined;
}

/** Moves one end of a wire. It keeps its place in the order if it still goes to the same node. */
export function reconnect(state: DocState, wire: string, source: string, target: string): Change | undefined {
  const graph = readDocument(state);
  const old = graph.edges.find((e) => e.id === wire);
  const rest = { ...graph, edges: graph.edges.filter((e) => e !== old) };
  if (!old || !canJoin(rest, source, target)) return undefined;
  return difference(graph, withWire(rest, source, target, old.disabled, target === old.target ? old.order : undefined));
}

/** Moves a wire up or down the order of those into the same node, and so changes the order of the curves. */
export function reorder(state: DocState, wire: string, by: -1 | 1): Change | undefined {
  const graph = readDocument(state);
  const moving = graph.edges.find((e) => e.id === wire);
  if (!moving) return undefined;
  const wires = wiresInto(graph, moving.target);
  const at = wires.indexOf(moving);
  const other = wires[at + by];
  if (!other) return undefined;
  wires[at + by] = moving;
  wires[at] = other;
  return difference(graph, withWiresInto(graph, moving.target, wires));
}

/** Copies of nodes, wired as the originals are: to each other's copies, or to the same nodes outside. */
export function duplicate(state: DocState, ids: string[]): { change: Change; ids: string[] } | undefined {
  const graph = readDocument(state);
  const copies = new Map<string, PlacedNode>();
  for (const id of ids) {
    const node = graph.nodes.find((n) => n.id === id);
    if (!node || node.type === "graph") continue;
    const { x, y } = node.position;
    copies.set(id, { ...node, id: crypto.randomUUID(), position: { x, y: y + SPACING.y } });
  }
  if (!copies.size) return undefined;

  let after: PlacedGraph = { ...graph, nodes: [...graph.nodes, ...moveClear([...copies.values()], graph.nodes)] };
  for (const { source, target, disabled } of [...graph.edges].sort((a, b) => a.order - b.order)) {
    if (!copies.has(source) && !copies.has(target)) continue;
    after = withWire(after, copies.get(source)?.id ?? source, copies.get(target)?.id ?? target, disabled);
  }
  return { change: difference(graph, after)!, ids: [...copies.values()].map((n) => n.id) };
}

/** Moves every node to where arrange() would put it. */
export function tidy(state: DocState): Change | undefined {
  const graph = readDocument(state);
  return difference(graph, arrange(graph));
}

export function setParam(id: string, name: string, value: ParamValue): Change {
  return { type: "props_changed", id, props: { [PARAM + name]: value } };
}

export function setDisabled(wire: string, disabled: boolean): Change {
  return { type: "props_changed", id: wire, props: { disabled: disabled || null } };
}

export function move(positions: Map<string, Point>): Change {
  const changes = [...positions].map(([id, { x, y }]): Change => {
    return { type: "props_changed", id, props: { position: [x, y] } };
  });
  return { type: "batch", changes };
}

// Working out the change

/** The change that makes one graph into the other. */
function difference(before: PlacedGraph, after: PlacedGraph): Change | undefined {
  const old = new Map(Object.entries(toDocument(before).entities));
  const now = new Map(Object.entries(toDocument(after).entities));
  const changes: Change[] = [];
  for (const id of old.keys()) if (!now.has(id)) changes.push({ type: "entity_removed", id });
  for (const [id, { kind, props }] of now) {
    const was = old.get(id);
    if (!was) {
      changes.push({ type: "entity_added", id, kind, props });
      continue;
    }
    const changed = changedProps(was.props, props);
    if (Object.keys(changed).length) changes.push({ type: "props_changed", id, props: changed });
  }
  return changes.length > 1 ? { type: "batch", changes } : changes[0];
}

function changedProps(before: Props, after: Props): Props {
  const names = Object.keys({ ...before, ...after });
  const changed = names.filter((name) => JSON.stringify(before[name]) !== JSON.stringify(after[name]));
  return Object.fromEntries(changed.map((name) => [name, after[name] ?? null]));
}

function added(before: PlacedGraph, after: PlacedGraph, { id }: PlacedNode): Added {
  return { change: difference(before, after)!, id };
}

// Nodes and wires

function hasPort(type: string | undefined, direction: PortDefinition["direction"]): boolean {
  return modules.some((m) => m.type === type && m.ports.some((p) => p.direction === direction));
}

/** Its settings are written out, so that a saved graph means the same even if a default changes. */
function newNode(type: string, position: Point): PlacedNode {
  const params = modules.find((m) => m.type === type)?.params ?? [];
  return { id: crypto.randomUUID(), type, params: Object.fromEntries(params.map((p) => [p.name, p.default])), position };
}

function newWire(source: string, target: string, order: number, disabled?: boolean): GraphEdge {
  return { id: `${source}-${target}`, source, target, order, ...(disabled && { disabled }) };
}

function withNode(graph: PlacedGraph, node: PlacedNode): PlacedGraph {
  return { ...graph, nodes: [...graph.nodes, node] };
}

/** With a new wire, last into its target unless `order` says otherwise. */
function withWire(graph: PlacedGraph, source: string, target: string, disabled?: boolean, order?: number): PlacedGraph {
  const last = wiresInto(graph, target).at(-1)?.order ?? -1;
  return { ...graph, edges: [...graph.edges, newWire(source, target, order ?? last + 1, disabled)] };
}

/** With these as the wires into a node, in this order. */
function withWiresInto(graph: PlacedGraph, target: string, wires: GraphEdge[]): PlacedGraph {
  const others = graph.edges.filter((e) => e.target !== target);
  return { ...graph, edges: [...others, ...wires.map((e, order) => ({ ...e, order }))] };
}

/** This node and every one that feeds it, however far back. */
function upstream({ edges }: PlacedGraph, id: string): Set<string> {
  const found = new Set([id]);
  // This goes on to those added on the way
  for (const target of found) for (const e of edges) if (e.target === target) found.add(e.source);
  return found;
}

function canJoin(graph: PlacedGraph, source: string, target: string): boolean {
  const type = (id: string) => graph.nodes.find((n) => n.id === id)?.type;
  return hasPort(type(source), "output")
    && hasPort(type(target), "input")
    && !graph.edges.some((e) => e.source === source && e.target === target)
    && !upstream(graph, source).has(target);
}

function removeNode(graph: PlacedGraph, id: string): PlacedGraph {
  const inputs = wiresInto(graph, id);
  let left = graph;
  for (const target of new Set(graph.edges.filter((e) => e.source === id).map((e) => e.target))) {
    const wires = wiresInto(left, target).flatMap((e) => {
      if (e.source !== id) return e;
      const joined = inputs.filter((input) => input.source !== target);
      return joined.map((input) => newWire(input.source, target, 0, input.disabled || e.disabled));
    });
    left = withWiresInto(left, target, withoutRepeats(wires));
  }
  return {
    nodes: left.nodes.filter((n) => n.id !== id),
    edges: left.edges.filter((e) => e.source !== id && e.target !== id),
  };
}

/** Only the first wire from each source, or the first that is on. */
function withoutRepeats(wires: GraphEdge[]): GraphEdge[] {
  const bySource = new Map<string, GraphEdge>();
  for (const e of wires) {
    const same = bySource.get(e.source);
    if (!same || same.disabled) bySource.set(e.source, e);
  }
  return [...bySource.values()];
}

// Finding places for new nodes

/** Puts a new module after another, taking over some of its wires out. */
function addAfter(graph: PlacedGraph, type: string, source: PlacedNode, out: GraphEdge[], position?: Point): Added {
  const next = { x: source.position.x + SPACING.x, y: source.position.y };
  const node = newNode(type, position ? { x: Math.max(position.x, next.x), y: position.y } : next);
  const edges = graph.edges.map((e) => (out.includes(e) ? newWire(node.id, e.target, e.order, e.disabled) : e));
  edges.push(newWire(source.id, node.id, 0));
  return addWithRoom(graph, node, edges);
}

/** Puts a new module before another, taking over all its wires in. */
function addBefore(graph: PlacedGraph, type: string, target: PlacedNode): Added {
  const sources = wiresInto(graph, target.id).map((e) => graph.nodes.find((n) => n.id === e.source)!.position.x);
  const x = sources.length ? Math.max(...sources) + SPACING.x : target.position.x - SPACING.x;
  const node = newNode(type, { x, y: target.position.y });
  const edges = graph.edges.map((e) => (e.target === target.id ? newWire(e.source, node.id, e.order, e.disabled) : e));
  edges.push(newWire(node.id, target.id, 0));
  return addWithRoom(graph, node, edges);
}

/** Puts a new source below everything else that feeds its target, and as far left. */
function addSource(graph: PlacedGraph, type: string, target: PlacedNode): Added {
  const feeders = upstream(graph, target.id);
  const places = graph.nodes.filter((n) => n !== target && feeders.has(n.id)).map((n) => n.position);
  const position = places.length
    ? { x: Math.min(...places.map((p) => p.x)), y: Math.max(...places.map((p) => p.y)) + SPACING.y }
    : { x: target.position.x - SPACING.x, y: target.position.y };
  const node = newNode(type, position);
  return addWithRoom(graph, node, withWire(graph, node.id, target.id).edges);
}

/** `edges` are all the wires there are to be. */
function addWithRoom(graph: PlacedGraph, node: PlacedNode, edges: GraphEdge[]): Added {
  return added(graph, makeRoom(withNode({ ...graph, edges }, node), node), node);
}

/** Moves whatever is after a new node to the right, only as far as it must. If that or the new node is then on top of
 *  something else, it moves down. */
function makeRoom(graph: PlacedGraph, newcomer: PlacedNode): PlacedGraph {
  const { ids, onward } = sortNodes(graph);
  const moved = new Map([[newcomer.id, newcomer]]);
  for (const id of ids) {
    const before = onward.filter((e) => e.target === id).flatMap((e) => moved.get(e.source) ?? []);
    const x = Math.max(...before.map((n) => n.position.x + SPACING.x));
    const node = graph.nodes.find((n) => n.id === id)!;
    if (x > node.position.x) moved.set(id, { ...node, position: { x, y: node.position.y } });
  }
  const nodes = graph.nodes.filter((n) => !moved.has(n.id));
  for (const node of moved.values()) nodes.push(...moveClear([node], nodes));
  return { ...graph, nodes };
}

/** Moves nodes down, all by the same amount, until none is on top of the others. */
function moveClear(nodes: PlacedNode[], others: PlacedNode[]): PlacedNode[] {
  // How far down would put one of them level with one of the others
  const levels = nodes.flatMap(({ position: { x, y } }) =>
    others.filter((n) => Math.abs(n.position.x - x) < NODE.width).map((n) => n.position.y - y));
  let down = 0;
  for (const level of levels.sort((a, b) => a - b)) if (Math.abs(level - down) < NODE.height) down = level + SPACING.y;
  return nodes.map((n) => ({ ...n, position: { x: n.position.x, y: n.position.y + down } }));
}
