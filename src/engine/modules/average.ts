import { shareAxis } from "../axis";
import type { Dataset, ModuleDefinition, ModuleOutput } from "../types";
import { through } from "./helpers";

/** In characters. An average of averages has the names of all their parts, so without this they could double each time. */
const LONGEST_NAME = 1000;

const failed = (message: string): ModuleOutput => ({ outputs: [], issues: [{ severity: "error", message }] });

export const averageModule: ModuleDefinition = {
  type: "average",
  name: "Average",
  group: "Across datasets",
  description: "The average of all the datasets, for the samples they share.",
  ports: through,
  params: [],
  label: () => "",
  run(inputs) {
    if (inputs.length < 2) return { outputs: inputs, issues: [] };
    const shared = shareAxis(inputs);
    if (!shared) return failed("These datasets are sampled at different times, so choose ones whose samples line up, such as all monthly.");
    const { axis, indices } = shared;
    const length = indices[0]!.length;
    if (!length) return failed("These datasets have no times in common, so choose ones that overlap.");

    const values = Float64Array.from({ length }, (_, i) => {
      const sum = inputs.reduce((total, d, k) => total + d.values[indices[k]![i]!]!, 0);
      return sum / inputs.length;
    });
    const whole = `Average of ${inputs.map((d) => d.name).join(", ")}`;
    const name = whole.length > LONGEST_NAME ? `${whole.slice(0, LONGEST_NAME)}…` : whole;
    const output: Dataset = { sourceId: "average", name, axis, values, history: [] };
    const unit = inputs[0]!.valueUnit;
    if (inputs.some((d) => d.valueUnit !== unit)) {
      const message = "These datasets have different units, so check that it makes sense to average them.";
      return { outputs: [output], issues: [{ severity: "warning", message }] };
    }
    return { outputs: [unit === undefined ? output : { ...output, valueUnit: unit }], issues: [] };
  },
};
