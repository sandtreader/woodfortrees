// The document: a flat map of nodes and wires, in the form that @sandtreader/collab shares. As in SynFlo, each param has
// a prop of its own, so that changing one is a small change.
//
//   node: { type, position: [x, y], "param.<name>": value }
//   edge: { source, target, order, disabled? }

import type { DocState, Entity, PropValue } from "@sandtreader/collab/protocol";
import type { Graph, GraphEdge, GraphNode, ParamValue } from "../engine";

export interface Point {
  x: number;
  y: number;
}

export interface PlacedNode extends GraphNode {
  /** Its top left corner. */
  position: Point;
}

export interface PlacedGraph extends Graph {
  nodes: PlacedNode[];
}

/** What comes before a param's name in its prop. */
export const PARAM = "param.";

export function toDocument({ nodes, edges }: PlacedGraph): DocState {
  const entities: [string, Entity][] = [];
  for (const { id, type, params, position } of nodes) {
    const settings = Object.fromEntries(Object.entries(params).map(([name, value]) => [PARAM + name, value]));
    entities.push([id, { kind: "node", props: { type, position: [position.x, position.y], ...settings } }]);
  }
  for (const { id, source, target, order, disabled } of edges) {
    entities.push([id, { kind: "edge", props: { source, target, order, ...(disabled && { disabled }) } }]);
  }
  return { entities: Object.fromEntries(entities) };
}

/** Leaves out whatever makes no sense, such as a wire to a node that isn't there. A node or wire that hasn't changed is
 *  the same object as last time. */
export function readDocument(state: DocState): PlacedGraph {
  const items = entriesOf(state?.entities).map(([id, entity]) => readEntity(id, entity));
  const nodes = items.flatMap(({ node }) => node ?? []);
  const ids = new Set(nodes.map((n) => n.id));
  const edges = items.flatMap(({ edge }) => (edge && ids.has(edge.source) && ids.has(edge.target) ? edge : []));
  return { nodes, edges };
}

/** The wires into a node, in order. */
export function wiresInto({ edges }: Graph, id: string): GraphEdge[] {
  return edges.filter((e) => e.target === id).sort((a, b) => a.order - b.order);
}

/** Only the first wire from each source, or the first that is on. */
export function withoutRepeats<T extends Pick<GraphEdge, "source" | "disabled">>(wires: T[]): T[] {
  const bySource = new Map<string, T>();
  for (const wire of wires) {
    const same = bySource.get(wire.source);
    if (!same || same.disabled) bySource.set(wire.source, wire);
  }
  return [...bySource.values()];
}

/** What an entity turned out to be: neither if it makes no sense. */
interface Item {
  node?: PlacedNode;
  edge?: GraphEdge;
}

/** Works because a change to an entity makes a new one. */
const known = new WeakMap<object, Item>();

// From here on nothing is certain to be what its type says, as the document may come from anywhere

function readEntity(id: string, entity: unknown): Item {
  if (!isObject(entity)) return {};
  let item = known.get(entity);
  if (!item) {
    const { kind, props } = entity as Partial<Entity>;
    item = !isObject(props) ? {} : kind === "node" ? readNode(id, props) : kind === "edge" ? readEdge(id, props) : {};
    known.set(entity, item);
  }
  return item;
}

function readNode(id: string, props: Record<string, PropValue>): Item {
  const { type, position } = props;
  if (typeof type !== "string" || !type) return {};
  const params = Object.entries(props)
    .filter((prop): prop is [string, ParamValue] => prop[0].startsWith(PARAM) && isParamValue(prop[1]))
    .map(([name, value]) => [name.slice(PARAM.length), value]);
  const [x, y] = Array.isArray(position) ? position : [];
  return { node: { id, type, params: Object.fromEntries(params), position: { x: numberOr0(x), y: numberOr0(y) } } };
}

function readEdge(id: string, { source, target, order, disabled }: Record<string, PropValue>): Item {
  if (typeof source !== "string" || typeof target !== "string") return {};
  return { edge: { id, source, target, order: numberOr0(order), ...(disabled === true && { disabled }) } };
}

const isObject = (x: unknown): x is object => typeof x === "object" && x !== null;
const isParamValue = (x: unknown): x is ParamValue => ["number", "string", "boolean"].includes(typeof x);
const numberOr0 = (x: unknown): number => (typeof x === "number" && Number.isFinite(x) ? x : 0);
const entriesOf = (x: unknown): [string, unknown][] => (isObject(x) ? Object.entries(x) : []);
