import { strideAxis } from "../axis";
import type { ModuleDefinition } from "../types";
import { perDataset, through } from "./helpers";

export const everyModule: ModuleDefinition = {
  type: "every",
  name: "Every",
  group: "Select",
  description: "Keeps one sample in every so many, starting with the first.",
  ports: through,
  params: [
    { name: "samples", label: "Samples", type: "integer", default: 12, min: 1, description: "Keep one in this many." },
  ],
  complex: true,
  label: (step) => `every ${step.params.samples}`,
  run(inputs, params) {
    const n = Number(params.samples);
    const pick = (values: Float64Array) => values.filter((_, i) => i % n === 0);
    return perDataset(inputs, (d) => ({
      output: { ...d, axis: strideAxis(d.axis, n), values: pick(d.values), ...(d.imag && { imag: pick(d.imag) }) },
    }));
  },
};
