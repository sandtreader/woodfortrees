import type { ModuleDefinition } from "../types";
import { perDataset, through } from "./helpers";

export const normaliseModule: ModuleDefinition = {
  type: "normalise",
  name: "Normalise",
  group: "Transform",
  description: "Scales and shifts each dataset to run from −0.5 to 0.5.",
  ports: through,
  params: [],
  label: () => "normalised",
  run: (inputs) =>
    perDataset(inputs, (d) => {
      const { valueUnit, ...rest } = d;
      let min = Infinity;
      let max = -Infinity;
      for (const v of d.values) {
        if (v < min) min = v;
        if (v > max) max = v;
      }
      if (!(max > min)) return { output: d }; // flat, or no data
      return { output: { ...rest, values: d.values.map((v) => (v - min) / (max - min) - 0.5) } };
    }),
};
