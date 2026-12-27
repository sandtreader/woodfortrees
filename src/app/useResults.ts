import { useMemo, useReducer } from "react";
import { createEngine, type Graph, type NodeResult } from "../engine";
import type { Catalogue } from "../model/catalogue";
import { createData } from "./data";
import { load } from "./load";
import { summarise, type Summary } from "./summary";

/** What every node of a graph comes to, and the whole of it. Fetches the datasets, and changes as they arrive. */
export function useResults(graph: Graph, catalogue: Catalogue): Summary & { results: Map<string, NodeResult> } {
  const [arrivals, arrive] = useReducer((n: number) => n + 1, 0);
  const engine = useMemo(() => createEngine(createData(catalogue, load, arrive)), [catalogue]);
  // Datasets arriving changes the results too
  const results = useMemo(() => engine.evaluate(graph, graph.nodes.map((n) => n.id)), [engine, graph, arrivals]);
  const summary = useMemo(() => summarise(graph, results), [graph, results]);
  return { results, ...summary };
}
