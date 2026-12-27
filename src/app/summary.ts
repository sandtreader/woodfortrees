import type { Dataset, Graph, GraphNode, NodeResult } from "../engine";
import { plain } from "../engine/modules/helpers";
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

/** How many of each make a century. A slope is only per something shorter if there is under a year of data. */
const IN_A_CENTURY: Record<string, number> = { decade: 10, year: 100 };

/** The slope of the first trend, such as "2.4°C/century", or undefined if there isn't one that can be put that way. */
export function perCentury(datasets: Dataset[]): string | undefined {
  const info = datasets.map((d) => d.history.at(-1)).find((step) => step?.module === "trend")?.info;
  const times = info && IN_A_CENTURY[info.per!];
  if (!times) return undefined;
  return `${plain((Number(info.slope) * times).toFixed(1))}${info.unit ?? ""}/century`;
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
