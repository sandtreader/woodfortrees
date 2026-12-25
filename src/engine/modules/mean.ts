import { sliceAxis } from "../axis";
import type { ModuleDefinition } from "../types";
import { middle, perDataset, runningMean, through } from "./helpers";

export const meanModule: ModuleDefinition = {
  type: "mean",
  name: "Mean",
  group: "Averaging",
  description: "Running mean, centred on each sample.",
  ports: through,
  params: [
    { name: "samples", label: "Samples", type: "integer", default: 12, min: 1, description: "How many samples to average." },
  ],
  label: (step) => `mean ${step.params.samples}`,
  run(inputs, params) {
    const n = Number(params.samples);
    return perDataset(inputs, (d) => {
      const values = runningMean(d.values, n);
      return { output: { ...d, axis: sliceAxis(d.axis, middle(n), middle(n) + values.length), values } };
    });
  },
};
