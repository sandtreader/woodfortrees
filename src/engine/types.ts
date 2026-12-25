// What flows along the wires, and what a processing module looks like.

/** Samples a whole number of months apart. */
export interface CalendarAxis {
  kind: "calendar";
  /** Month of the first sample, counted from January of year 0. */
  start: number;
  /** Months between samples: 1 monthly, 12 yearly. */
  step: number;
}

/** Samples a fixed length of time apart. */
export interface FixedAxis {
  kind: "fixed";
  /** Time of the first sample, in ms since 1970, UTC. */
  start: number;
  /** ms between samples. */
  step: number;
}

/** Unevenly spaced samples, in time order. */
export interface ExplicitAxis {
  kind: "explicit";
  /** Time of each sample, in ms since 1970, UTC. */
  times: Float64Array;
}

export type TimeAxis = CalendarAxis | FixedAxis | ExplicitAxis;

/** Harmonics, after a Fourier transform. */
export interface FrequencyAxis {
  kind: "frequency";
  /** Harmonic of the first sample; 0 is the mean. */
  start: number;
  /** Harmonics between samples. */
  step: number;
  /** Harmonics in the whole transform, even if some have since been cut. */
  total: number;
  /** The time axis to go back to. */
  time: TimeAxis;
}

export type Axis = TimeAxis | FrequencyAxis;

/** One thing done to a dataset. */
export interface Step {
  module: string;
  params: Params;
  /** What the module found out, such as a trend's slope. */
  info?: StepInfo;
}

export type StepInfo = Record<string, number | string>;

/** Never changed once made: each module returns new ones. */
export interface Dataset {
  /** Catalogue id, or the module that made it. */
  sourceId: string;
  name: string;
  /** Unit of the values, e.g. "°C". */
  valueUnit?: string;
  sourceUrl?: string;
  referenceUrl?: string;
  /** Time of a sample is the start of its period. */
  axis: Axis;
  /** NaN where there is no data. */
  values: Float64Array;
  /** Imaginary parts, after a Fourier transform only. */
  imag?: Float64Array;
  /** What has been done since the source, in order. */
  history: Step[];
}

export type ParamValue = number | string | boolean;
export type Params = Record<string, ParamValue>;

export interface ParamDefinition {
  name: string;
  label: string;
  type: "number" | "integer" | "enum" | "time" | "dataset";
  default: ParamValue;
  min?: number;
  /** How much one press of an arrow key changes it; 1 if absent. */
  step?: number;
  /** Choices, for an enum. */
  options?: string[];
  description: string;
}

export interface PortDefinition {
  name: string;
  direction: "input" | "output";
}

export interface Issue {
  /** "pending" is not a fault: the data is still on its way. */
  severity: "error" | "warning" | "pending";
  message: string;
  /** Name of the dataset concerned, if it is only one of them. */
  dataset?: string;
}

export interface RunContext {
  /** "unavailable" if there is such a dataset, but we can't get its data. */
  dataset(id: string): Dataset | "loading" | "unavailable" | "unknown";
}

export interface ModuleOutput {
  outputs: Dataset[];
  issues: Issue[];
  /** For the history of each output, in the same order. */
  info?: (StepInfo | undefined)[];
}

export interface NodeResult {
  outputs: Dataset[];
  issues: Issue[];
}

export interface ModuleDefinition {
  /** Machine key, as saved in files and URLs, so never change one. */
  type: string;
  name: string;
  group: string;
  /** One line for the palette and Inspector. */
  description: string;
  ports: PortDefinition[];
  params: ParamDefinition[];
  /** The only kind of data it can take; either kind if absent. */
  domain?: "time" | "frequency";
  /** Handles imaginary parts. Otherwise it is given only the real part. */
  complex?: boolean;
  /** How a step reads in the legend; "" to leave it out. */
  label(step: Step): string;
  /** Called through runModule(), which has already checked the params and inputs. */
  run(inputs: Dataset[], params: Params, context: RunContext): ModuleOutput;
}

export interface GraphNode {
  id: string;
  type: string;
  params: Params;
}

export interface GraphEdge {
  id: string;
  /** Node ids. */
  source: string;
  target: string;
  /** Sorts the edges into one input, and so the curves and their colours. */
  order: number;
  disabled?: boolean;
}

export interface Graph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}
