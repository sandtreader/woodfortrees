// What nodes and wires say.

import { legend, modules, type Dataset, type GraphNode, type Issue, type NodeResult, type Params } from "../engine";
import { plain, span } from "../engine/modules/helpers";
import { findDataset, type Catalogue } from "../model/catalogue";

/** What a node says: "Mean" and "12", or "GISTEMP" and "Dataset". The detail can be "". */
export function nodeText(node: GraphNode, catalogue: Catalogue): { title: string; detail: string } {
  const module = modules.find((m) => m.type === node.type);
  if (!module) return { title: node.type, detail: "" };
  const params: Params = Object.fromEntries(module.params.map((p) => [p.name, node.params[p.name] ?? p.default]));
  if (node.type === "dataset") {
    const id = String(params.id);
    return { title: findDataset(catalogue, id)?.name ?? id, detail: module.name };
  }
  return { title: module.name, detail: settingsText(node.type, params) };
}

function settingsText(type: string, params: Params): string {
  if (type === "scale") return `× ${plain(params.factor)}`;
  if (type === "test-signal") return params.shape === "noise" ? "noise" : `${params.shape}, ${plain(params.cycles)}`;
  if ("from" in params) return span("", params);
  return Object.values(params).map(plain).join(", ");
}

/** A Linear trend's slope, e.g. "+0.192 °C/decade", or "" for anything else or if there are several. */
export function slopeText(node: GraphNode, result: NodeResult | undefined): string {
  if (node.type !== "trend" || result?.outputs.length !== 1) return "";
  const step = result.outputs[0]!.history.at(-1);
  const label = step && modules.find((m) => m.type === "trend")!.label(step);
  return label?.replace(/^trend ?/, "") ?? "";
}

/** The issues to tell the reader about. */
export function problemsOf(result: NodeResult | undefined): Issue[] {
  return result?.issues.filter((issue) => issue.severity !== "pending") ?? [];
}

export function issueText({ dataset, message }: Issue): string {
  return dataset ? `${dataset}: ${message}` : message;
}

/** The legends of these curves, or the source node's title if there are none. */
export function carriedText(curves: Dataset[], source: GraphNode | undefined, catalogue: Catalogue): string {
  if (curves.length) return curves.map((d) => legend(d)).join(", ");
  return source ? nodeText(source, catalogue).title : "";
}
