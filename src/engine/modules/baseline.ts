import type { ModuleDefinition } from "../types";
import { perDataset, period, span, tally, through } from "./helpers";

export const baselineModule: ModuleDefinition = {
  type: "baseline",
  name: "Baseline",
  group: "Transform",
  description: "Shifts each dataset so that it averages zero over a period, to compare datasets that have different baselines.",
  ports: through,
  params: [
    { name: "from", label: "From", type: "time", default: "", description: "Start of the period. Blank for the beginning." },
    { name: "to", label: "To", type: "time", default: "", description: "End of the period, not included. Blank for the end." },
  ],
  domain: "time",
  label: (step) => span("baseline", step.params) || "baseline",
  run: (inputs, params) =>
    perDataset(inputs, (d) => {
      const base = period(d, params);
      if ("error" in base) return base;
      const { sum, present } = tally(d.values.slice(base.from, base.to));
      if (!present) return { error: "There is no data in the baseline period, so choose one that this dataset covers." };
      const mean = sum / present;
      return { output: { ...d, values: d.values.map((v) => v - mean) }, info: { mean } };
    }),
};
