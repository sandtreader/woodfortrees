import type { ModuleDefinition } from "../types";
import { perDataset, through } from "./helpers";

export const integralModule: ModuleDefinition = {
  type: "integral",
  name: "Integral",
  group: "Transform",
  description: "The running total of the samples.",
  ports: through,
  params: [],
  label: () => "integral",
  run: (inputs) =>
    perDataset(inputs, (d) => {
      let total = 0;
      const values = d.values.map((v) => (Number.isNaN(v) ? NaN : (total += v)));
      return { output: { ...d, values } };
    }),
};
