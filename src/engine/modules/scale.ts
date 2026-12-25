import type { ModuleDefinition } from "../types";
import { perDataset, plain, through } from "./helpers";

export const scaleModule: ModuleDefinition = {
  type: "scale",
  name: "Scale",
  group: "Transform",
  description: "Multiplies every sample.",
  ports: through,
  params: [
    { name: "factor", label: "Factor", type: "number", default: 1, step: 0.1, description: "What to multiply by." },
  ],
  complex: true,
  label: (step) => `× ${plain(step.params.factor)}`,
  run(inputs, params) {
    const multiply = (values: Float64Array) => values.map((v) => v * Number(params.factor));
    return perDataset(inputs, (d) => ({
      output: { ...d, values: multiply(d.values), ...(d.imag && { imag: multiply(d.imag) }) },
    }));
  },
};
