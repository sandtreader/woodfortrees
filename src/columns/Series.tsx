import { Key } from "../chart/Key";
import { modules, type Dataset, type Issue, type NodeResult, type ParamDefinition, type ParamValue } from "../engine";
import { carriedText, issueText } from "../graph/text";
import { findDataset, type Catalogue } from "../model/catalogue";
import type { Column, Entry } from "../model/columns";
import type { PlacedGraph } from "../model/document";
import { upstream } from "../model/edits";
import type { DocumentStore } from "../model/store";
import { NumberBox, TextBox } from "../panels/boxes";
import { DatasetOptions, RetiredNote } from "../panels/DatasetField";
import { Issues } from "../panels/Issues";
import { isTime } from "../panels/time";
import { signalValue, sourceValue, withCycles, withParam, withSource, withStep } from "./changes";

const signalParams = modules.find((m) => m.type === "test-signal")!.params;
const shapes = signalParams.find((p) => p.name === "shape")!.options!;
const cycles = signalParams.find((p) => p.name === "cycles")!;

const signalOptions = (
  <optgroup label="Test signals">
    {shapes.map((shape) => <option key={shape} value={signalValue(shape)}>{shape[0]!.toUpperCase() + shape.slice(1)}</option>)}
  </optgroup>
);

/** What can be done to one series: an Average is of several. */
const stepModules = modules.filter((m) => m.ports.length === 2 && m.type !== "average");
const stepOptions = [...new Set(stepModules.map((m) => m.group))].map((group) => (
  <optgroup key={group} label={group}>
    {stepModules.filter((m) => m.group === group).map(({ type, name, params }) => (
      <option key={type} value={type}>
        {params.length ? `${name} (${params.map((p) => p.label.toLowerCase()).join(", ")})` : name}
      </option>
    ))}
  </optgroup>
));

export interface SeriesProps {
  /** From 1. */
  n: number;
  column: Column;
  /** Which of the Graph's curves it is, if it is drawn. */
  curve?: number;
  store: DocumentStore;
  graph: PlacedGraph;
  catalogue: Catalogue;
  /** Of every node. */
  results: Map<string, NodeResult>;
  onChange: (change: (column: Column) => Column) => void;
  onTurnOn: () => void;
  /** Absent if it can't be deleted. */
  onDelete?: () => void;
}

/** One column of the table: a series' data, and then its steps with a blank one to add another. */
export function Series(props: SeriesProps) {
  const { n, column, curve, store, results, onChange, onTurnOn, onDelete } = props;
  const { source, steps, off } = column;
  const name = `Series ${n}`;
  const outputs = (entry: Entry | undefined) => resultOf(entry, results)?.outputs ?? [];
  const names = outputs(source).map((d) => d.name);
  /** Another series may go through the same node, and a problem may be only that one's. */
  const isOurs = ({ dataset }: Issue) => dataset === undefined || names.includes(dataset);

  return (
    <section className={off ? "column is-off" : "column"} aria-label={name} tabIndex={-1}>
      <header>
        <h2>{name} {curve !== undefined && <Key n={curve} />}</h2>
        {off && <button type="button" aria-label={`Turn on series ${n}`} onClick={onTurnOn}>Turn on</button>}
        {onDelete && <button type="button" aria-label={`Delete series ${n}`} onClick={onDelete}>Delete</button>}
      </header>
      <Source {...props} name={name} />
      <ol className="column-steps">
        {[...steps, undefined].map((step, i) => (
          <Step
            key={i} name={`${name} step ${i + 1}`} step={step} store={store}
            inputs={outputs(steps[i - 1] ?? source)}
            issues={(resultOf(step, results)?.issues ?? []).filter(isOurs)}
            onType={(type) => onChange((c) => withStep(c, i, type))}
            onParam={(param, value) => onChange((c) => withParam(c, i, param, value))}
          />
        ))}
      </ol>
    </section>
  );
}

function Source({ name, column: { source }, store, graph, catalogue, results, onChange }: SeriesProps & { name: string }) {
  const isDataset = source?.type === "dataset";
  const isSignal = source?.type === "test-signal";
  const value = sourceValue(source);
  // It may have an old name
  const entry = isDataset ? findDataset(catalogue, value) : undefined;
  const chosen = entry?.id ?? value;
  const isOffered = entry !== undefined || shapes.some((shape) => signalValue(shape) === value);
  const node = graph.nodes.find((x) => x.id === source?.id);

  return (
    <div className="column-source">
      <div className="column-choice">
        <select aria-label={`${name} data`} value={chosen} onChange={(e) => onChange((c) => withSource(c, e.target.value))}>
          {!isOffered && (
            <option value={chosen}>
              {source ? carriedText(resultOf(source, results)?.outputs ?? [], node, catalogue) : "Choose data…"}
            </option>
          )}
          <DatasetOptions catalogue={catalogue}>{signalOptions}</DatasetOptions>
        </select>
        {isSignal && source.params.shape !== "noise" && (
          <span className="column-settings">
            <Setting
              param={cycles} of={name} value={source.params.cycles} inputs={[]} store={store}
              onChange={(count) => onChange((c) => withCycles(c, Number(count)))}
            />
            <span className="field-note" aria-hidden="true">cycles</span>
          </span>
        )}
      </div>
      {source && !isDataset && !isSignal && (
        <p className="column-note">This can only be changed in the graphical editor, or choose other data to replace it.</p>
      )}
      {entry && <RetiredNote entry={entry} catalogue={catalogue} onChange={(id) => onChange((c) => withSource(c, id))} />}
      <Issues issues={sourceIssues(source, graph, results)} />
    </div>
  );
}

interface StepProps {
  name: string;
  /** Absent for the blank one at the end. */
  step?: Entry;
  /** The datasets that come into it. */
  inputs: Dataset[];
  issues: Issue[];
  store: DocumentStore;
  /** Called with "" to take the step out. */
  onType: (type: string) => void;
  onParam: (name: string, value: ParamValue) => void;
}

function Step({ name, step, inputs, issues, store, onType, onParam }: StepProps) {
  const type = step?.type ?? "";
  const module = stepModules.find((m) => m.type === type);
  return (
    <li>
      <div className="column-choice">
        <select aria-label={name} value={type} onChange={(e) => onType(e.target.value)}>
          <option value="">-</option>
          {step && !module && <option value={type}>{type}</option>}
          {stepOptions}
        </select>
        {step && module && module.params.length > 0 && (
          <span className="column-settings">
            {module.params.map((param) => (
              <Setting
                key={param.name} param={param} of={name} value={step.params[param.name]} inputs={inputs} store={store}
                onChange={(value) => onParam(param.name, value)}
              />
            ))}
          </span>
        )}
      </div>
      <Issues issues={issues} />
    </li>
  );
}

interface SettingProps {
  param: ParamDefinition;
  /** The name of what it is a setting of. */
  of: string;
  /** The default if absent. */
  value: ParamValue | undefined;
  inputs: Dataset[];
  store: DocumentStore;
  onChange: (value: ParamValue) => void;
}

/** A box with no label to see, as the list beside it says what it is. No step has any other kind of setting. */
function Setting({ param, of, value = param.default, inputs, store, onChange }: SettingProps) {
  const label = param.label.toLowerCase();
  const about = { "aria-label": `${of} ${label}`, title: param.description };
  if (param.type !== "time") {
    return <NumberBox {...about} param={param} value={Number(value)} store={store} onChange={onChange} />;
  }
  return (
    <TextBox
      {...about} className="time-box" placeholder={label} value={String(value)}
      accepts={(text) => isTime(text, inputs)} onChange={onChange}
    />
  );
}

function resultOf(entry: Entry | undefined, results: Map<string, NodeResult>): NodeResult | undefined {
  return entry?.id === undefined ? undefined : results.get(entry.id);
}

/** The problems of a source and of whatever feeds it, as those nodes aren't in the table. Each is only said once. */
function sourceIssues(source: Entry | undefined, graph: PlacedGraph, results: Map<string, NodeResult>): Issue[] {
  const live = { ...graph, edges: graph.edges.filter((e) => !e.disabled) };
  const ids = source?.id === undefined ? [] : [...upstream(live, source.id)];
  const issues = ids.flatMap((id) => results.get(id)?.issues ?? []);
  return [...new Map(issues.map((issue) => [issueText(issue), issue])).values()];
}
