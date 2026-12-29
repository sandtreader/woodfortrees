import type { Dataset, Graph, Issue, ModuleDefinition, NodeResult, Params, RunContext } from "./types";
import { modules as allModules } from "./modules";
import { runModule } from "./run";

// A graph can come from anyone, in a link, so there are limits to what it can make us do. Few people would ever reach
// them, and a node that does isn't run.

/** Curves into a node. Wires that part and meet again double the curves each time, so without this a small graph could
 *  have millions. */
export const MOST_CURVES = 100;
/** Samples in the whole graph, counting what each node is given or what it gives, whichever is more: the one takes time,
 *  and the other room. This many take 160 MB, or twice that if they are all harmonics. */
const MOST_SAMPLES = 20_000_000;
/** What a curve counts as if it has fewer samples than this, because its history and the rest of it take up room too. */
const LEAST_SAMPLES = 1000;

export interface Engine {
  /** Results for the target nodes and everything they depend on. Targets default to the Graph nodes. Results are
   *  the same objects as last time wherever nothing has changed. */
  evaluate(graph: Graph, targets?: string[]): Map<string, NodeResult>;
}

/** What a node did last time. */
interface Memory {
  type: string;
  params: Params;
  /** Absent if the node must run again even if nothing seems to have changed. */
  inputs?: Dataset[];
  result: NodeResult;
}

export function createEngine(context: RunContext, modules: ModuleDefinition[] = allModules): Engine {
  const definitions = new Map(modules.map((m) => [m.type, m]));
  const memories = new Map<string, Memory>();

  return {
    evaluate(graph, targets) {
      const nodes = new Map(graph.nodes.map((n) => [n.id, n]));
      for (const id of memories.keys()) if (!nodes.has(id)) memories.delete(id);

      const wanted = targets ?? graph.nodes.filter((n) => n.type === "graph").map((n) => n.id);
      const sources = findSources(graph);
      const results = new Map<string, NodeResult>();
      /** Samples so far, whether the results are new or remembered. */
      let samples = 0;

      function setResult(id: string, result: NodeResult, inputs: Dataset[] = []): void {
        results.set(id, result);
        samples += Math.max(countSamples(inputs), countSamples(result.outputs));
      }

      /** Keeps a node's last result if the new one is no different, so that what it feeds needn't run again. It has no
       *  inputs if it wasn't run. */
      function remember(id: string, result: NodeResult, inputs?: Dataset[], asked = false): void {
        const { type, params } = nodes.get(id)!;
        const last = memories.get(id)?.result;
        const kept = last && sameResult(last, result) ? last : result;
        memories.set(id, { type, params: { ...params }, inputs: asked ? undefined : inputs, result: kept });
        setResult(id, kept, inputs);
      }

      function evaluateNode(id: string): void {
        const { type, params } = nodes.get(id)!;
        const definition = definitions.get(type);
        if (!definition) return remember(id, failure(`There is no module called “${type}”, so replace this node with another.`));

        const inputs = sources.get(id)!.flatMap((source) => results.get(source)!.outputs);
        // Before looking at what is remembered, so that the same graph always gives the same results
        if (inputs.length > MOST_CURVES) {
          return remember(id, failure(`This is given more than ${MOST_CURVES} curves, so take away some of its wires.`));
        }
        if (samples + countSamples(inputs) > MOST_SAMPLES) {
          return remember(id, failure("This graph has too much data in it, so take away some of its nodes."));
        }

        const last = memories.get(id);
        if (last?.inputs && last.type === type && sameParams(last.params, params) && sameItems(last.inputs, inputs)) {
          setResult(id, last.result, inputs);
          return;
        }
        // What the context gives can change at any time, such as when a dataset arrives, so a node that asks must run again.
        let asked = false;
        const watched: RunContext = {
          dataset(name) {
            asked = true;
            return context.dataset(name);
          },
        };
        const result = runModule(definition, inputs, params, watched);
        remember(id, result, inputs, asked);
      }

      for (const group of dependencyOrder(wanted.filter((id) => nodes.has(id)), sources)) {
        const isLoop = group.length > 1 || sources.get(group[0]!)!.includes(group[0]!);
        if (isLoop) for (const id of group) remember(id, failure("This node is part of a loop, so remove one of the connections in it."));
        else evaluateNode(group[0]!);
      }
      return results;
    },
  };
}

const failure = (message: string): NodeResult => ({ outputs: [], issues: [{ severity: "error", message }] });

const countSamples = (curves: Dataset[]): number =>
  curves.reduce((total, d) => total + Math.max(LEAST_SAMPLES, d.values.length), 0);

/** For each node, the nodes wired into it, in order. */
function findSources(graph: Graph): Map<string, string[]> {
  const sources = new Map<string, string[]>(graph.nodes.map((n) => [n.id, []]));
  for (const edge of [...graph.edges].sort((a, b) => a.order - b.order)) {
    if (!edge.disabled && sources.has(edge.source)) sources.get(edge.target)?.push(edge.source);
  }
  return sources;
}

/** The targets and all they depend on, in groups, with each group after those it depends on. Nodes that depend on each
 *  other, and so are on a loop, share a group; any other node is alone. This is Tarjan's algorithm, with its own stack
 *  because a long chain would overflow the call stack. */
function dependencyOrder(targets: string[], sources: Map<string, string[]>): string[][] {
  const groups: string[][] = [];
  /** When each node was first reached. */
  const reached = new Map<string, number>();
  /** Nodes not yet in a group, in the order reached. */
  const open: string[] = [];
  /** For each open node, the earliest open node it is known to depend on. */
  const earliest = new Map<string, number>();
  const path: { id: string; rest: Iterator<string> }[] = [];

  function enter(id: string): void {
    earliest.set(id, reached.size);
    reached.set(id, reached.size);
    open.push(id);
    path.push({ id, rest: sources.get(id)!.values() });
  }

  function dependsOn(id: string, time: number): void {
    earliest.set(id, Math.min(earliest.get(id)!, time));
  }

  for (const target of targets) {
    if (!reached.has(target)) enter(target);
    while (path.length) {
      const { id, rest } = path.at(-1)!;
      const next = rest.next();
      if (!next.done) {
        if (!reached.has(next.value)) enter(next.value);
        else if (earliest.has(next.value)) dependsOn(id, reached.get(next.value)!);
        continue;
      }

      path.pop();
      const time = earliest.get(id)!;
      if (time < reached.get(id)!) {
        dependsOn(path.at(-1)!.id, time);
        continue;
      }
      const group = open.splice(open.lastIndexOf(id));
      for (const member of group) earliest.delete(member);
      groups.push(group);
    }
  }
  return groups;
}

function sameItems<T>(a: T[], b: T[]): boolean {
  return a.length === b.length && a.every((item, i) => item === b[i]);
}

function sameParams(a: Params, b: Params): boolean {
  const names = Object.keys(a);
  return names.length === Object.keys(b).length && names.every((name) => name in b && Object.is(a[name], b[name]));
}

function sameIssue(a: Issue, b: Issue): boolean {
  return a.severity === b.severity && a.message === b.message && a.dataset === b.dataset;
}

function sameResult(a: NodeResult, b: NodeResult): boolean {
  return sameItems(a.outputs, b.outputs) && a.issues.length === b.issues.length && a.issues.every((issue, i) => sameIssue(issue, b.issues[i]!));
}
