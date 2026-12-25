import {
  indexAt, modules, type Dataset, type Issue, type NodeResult, type ParamDefinition, type ParamValue,
} from "../engine";
import { issueText } from "../graph/text";
import type { Catalogue } from "../model/catalogue";
import { wiresInto, type PlacedGraph, type PlacedNode } from "../model/document";
import { duplicate, remove, setParam } from "../model/edits";
import type { DocumentStore } from "../model/store";
import { DatasetField } from "./DatasetField";
import { ChoiceField, NumberField, TextField } from "./fields";
import { Inputs } from "./Inputs";
import "./panels.css";
import { ProblemMark } from "./ProblemMark";
import { spanText } from "./span";

export interface InspectorProps {
  node: PlacedNode;
  graph: PlacedGraph;
  store: DocumentStore;
  catalogue: Catalogue;
  /** Of every node. */
  results: Map<string, NodeResult>;
  /** Called with the ids of what should now be selected. */
  onSelect?: (ids: string[]) => void;
}

/** The settings of one node. */
export function Inspector({ onSelect, ...props }: InspectorProps) {
  const { node, graph, store, catalogue, results } = props;
  const module = modules.find((m) => m.type === node.type);
  const inputs = wiresInto(graph, node.id)
    .filter((wire) => !wire.disabled)
    .flatMap((wire) => results.get(wire.source)?.outputs ?? []);
  const name = module?.name ?? node.type;

  function copy() {
    const copies = duplicate(store.state, [node.id]);
    if (!copies) return;
    store.commit(copies.change);
    onSelect?.(copies.ids);
  }
  function erase() {
    const change = remove(store.state, [node.id]);
    if (change) store.commit(change);
  }

  return (
    <section className="panel inspector" aria-label={`${name} settings`}>
      <h2>{name}</h2>
      {module && <p className="inspector-about">{module.description}</p>}
      <Issues issues={results.get(node.id)?.issues ?? []} />
      {module?.params.map((param) => (
        <Param
          key={param.name} param={param} value={node.params[param.name] ?? param.default}
          inputs={inputs} catalogue={catalogue} store={store}
          onChange={(value) => store.commit(setParam(node.id, param.name, value))}
        />
      ))}
      <Inputs {...props} />
      {node.type !== "graph" && (
        <div className="inspector-actions">
          <button type="button" onClick={copy}>Duplicate</button>
          <button type="button" onClick={erase}>Delete</button>
        </div>
      )}
    </section>
  );
}

function Issues({ issues }: { issues: Issue[] }) {
  if (!issues.length) return null;
  return (
    <ul className="issues">
      {issues.map((issue, i) => (
        <li key={i} className={issue.severity}>
          {issue.severity !== "pending" && <ProblemMark severity={issue.severity} />}
          <span>{issueText(issue)}</span>
        </li>
      ))}
    </ul>
  );
}

interface ParamProps {
  param: ParamDefinition;
  value: ParamValue;
  /** The datasets that come into the node. */
  inputs: Dataset[];
  catalogue: Catalogue;
  store: DocumentStore;
  onChange: (value: ParamValue) => void;
}

function Param({ param, value, inputs, catalogue, store, onChange }: ParamProps) {
  switch (param.type) {
    case "number":
    case "integer": {
      const length = param.name === "samples" && spanText(inputs.map((d) => d.axis), Number(value));
      const note = length ? `= ${length}` : undefined;
      return <NumberField param={param} value={Number(value)} note={note} store={store} onChange={onChange} />;
    }
    case "enum":
      return <ChoiceField param={param} value={String(value)} onChange={onChange} />;
    case "time":
      return <TextField param={param} value={String(value)} accepts={(text) => isTime(text, inputs)} onChange={onChange} />;
    case "dataset":
      return <DatasetField value={String(value)} catalogue={catalogue} onChange={onChange} />;
  }
}

/** Whether a time makes sense for any of the inputs, or for monthly data if there are none. It can be blank. */
function isTime(text: string, inputs: Dataset[]): boolean {
  if (!text) return true;
  if (!inputs.length) return indexAt({ kind: "calendar", start: 0, step: 1 }, 1, text) !== undefined;
  return inputs.some(({ axis, values }) => indexAt(axis, values.length, text) !== undefined);
}
