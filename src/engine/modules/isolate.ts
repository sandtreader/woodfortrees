import type { ModuleDefinition } from "../types";
import { cut, middle, perDataset, runningMean, through } from "./helpers";

export const isolateModule: ModuleDefinition = {
  type: "isolate",
  name: "Isolate",
  group: "Averaging",
  description: "What is left when the running mean is taken away.",
  ports: through,
  params: [
    { name: "samples", label: "Samples", type: "integer", default: 12, min: 1, description: "How many samples to average." },
  ],
  label: (step) => `isolate ${step.params.samples}`,
  run(inputs, params) {
    const n = Number(params.samples);
    return perDataset(inputs, (d) => {
      const means = runningMean(d.values, n);
      const original = cut(d, middle(n), middle(n) + means.length);
      return { output: { ...original, values: original.values.map((v, i) => v - means[i]!) } };
    });
  },
};
