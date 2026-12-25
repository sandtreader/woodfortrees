import type { ModuleDefinition } from "../types";
import { cut, perDataset, through } from "./helpers";

export const lastModule: ModuleDefinition = {
  type: "last",
  name: "Last",
  group: "Select",
  description: "Keeps only the last samples.",
  ports: through,
  params: [
    { name: "samples", label: "Samples", type: "integer", default: 120, min: 1, description: "How many to keep." },
  ],
  complex: true,
  label: (step) => `last ${step.params.samples}`,
  run: (inputs, params) =>
    perDataset(inputs, (d) => {
      const count = d.values.length;
      return { output: cut(d, Math.max(0, count - Number(params.samples)), count) };
    }),
};
