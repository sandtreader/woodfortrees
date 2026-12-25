import type { Dataset, Graph, GraphNode, NodeResult } from "../engine";
import type { Catalogue, CatalogueEntry } from "../model/catalogue";

export interface Summary {
  /** The curves to draw. The same array as last time if none has changed. */
  datasets: Dataset[];
  /** Whether more is on its way. */
  loading: boolean;
  problems: string[];
}

const NOTHING: Dataset[] = [];

/** What the results come to, for the Graph and all that it depends on. */
export function summarise(graph: Graph, results: Map<string, NodeResult>): Summary {
  const end = graph.nodes.find((n) => n.type === "graph");
  if (!end) return { datasets: NOTHING, loading: false, problems: [] };

  const issues = drawnNodes(graph).flatMap((n) => results.get(n.id)?.issues ?? []);
  const problems = issues
    .filter((i) => i.severity !== "pending")
    .map((i) => (i.dataset ? `${i.dataset}: ${i.message}` : i.message));
  return {
    datasets: results.get(end.id)?.outputs ?? NOTHING,
    loading: issues.some((i) => i.severity === "pending"),
    problems: [...new Set(problems)],
  };
}

/** The datasets that are drawn, each once. An average has its sources in its place. */
export function sourcesOf(graph: Graph, catalogue: Catalogue): CatalogueEntry[] {
  const find = (id: string) => catalogue.datasets.filter((d) => d.id === id);
  return [...new Set(drawnNodes(graph)
    .filter((n) => n.type === "dataset")
    .flatMap((n) => find(String(n.params.id)))
    .flatMap((entry) => (entry.sources ? entry.sources.flatMap(find) : [entry])))];
}

/** One dataset from each provider whose data is drawn. */
export function creditsFor(graph: Graph, catalogue: Catalogue): CatalogueEntry[] {
  return [...new Map(sourcesOf(graph, catalogue).map((e) => [e.provider, e])).values()];
}

/** The Graph and every node that feeds it. */
function drawnNodes(graph: Graph): GraphNode[] {
  const found = new Set(graph.nodes.filter((n) => n.type === "graph").map((n) => n.id));
  // A set gives its loop whatever is added on the way
  for (const target of found) {
    for (const e of graph.edges) if (e.target === target && !e.disabled) found.add(e.source);
  }
  return graph.nodes.filter((n) => found.has(n.id));
}
