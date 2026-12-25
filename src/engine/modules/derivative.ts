import type { ModuleDefinition } from "../types";
import { cut, perDataset, through } from "./helpers";

export const derivativeModule: ModuleDefinition = {
  type: "derivative",
  name: "Derivative",
  group: "Transform",
  description: "The change from each sample to the next.",
  ports: through,
  params: [],
  label: () => "derivative",
  run: (inputs) =>
    perDataset(inputs, (d) => {
      const later = cut(d, 1, d.values.length);
      return { output: { ...later, values: later.values.map((v, i) => v - d.values[i]!) } };
    }),
};
