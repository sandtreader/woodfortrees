import type { Dataset, Graph, NodeResult } from "../engine";
import { wiresInto } from "../model/document";

export interface Curve {
  dataset: Dataset;
  /** Its place among the Graph's curves, which sets its look. */
  n: number;
}

/** The curves that each wire brings into the Graph, by the wire's id. The Graph passes on its inputs in order, but may
 *  leave some out. */
export function curvesByWire(graph: Graph, results: Map<string, NodeResult>): Map<string, Curve[]> {
  const curves = new Map<string, Curve[]>();
  const end = graph.nodes.find((n) => n.type === "graph");
  const drawn = (end && results.get(end.id)?.outputs) ?? [];
  let n = 0;
  for (const wire of end ? wiresInto(graph, end.id) : []) {
    const brought: Curve[] = [];
    for (const dataset of wire.disabled ? [] : results.get(wire.source)?.outputs ?? []) {
      if (dataset === drawn[n]) brought.push({ dataset, n: n++ });
    }
    curves.set(wire.id, brought);
  }
  return curves;
}
