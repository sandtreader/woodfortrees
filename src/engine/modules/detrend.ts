import { distanceAt } from "../axis";
import type { ModuleDefinition } from "../types";
import { perDataset, plain, through } from "./helpers";

export const detrendModule: ModuleDefinition = {
  type: "detrend",
  name: "Detrend",
  group: "Transform",
  description: "Takes away a straight slope, from nothing at the first sample to the full amount at the last.",
  ports: through,
  params: [
    { name: "amount", label: "Amount", type: "number", default: 0, step: 0.1, description: "Rise to take away from first sample to last. Can be negative." },
  ],
  label: (step) => `detrend ${plain(step.params.amount)}`,
  run: (inputs, params) =>
    perDataset(inputs, (d) => {
      const whole = distanceAt(d.axis, d.values.length - 1);
      if (!(whole > 0)) return { output: d }; // a single sample has no slope
      const values = d.values.map((v, i) => v - (Number(params.amount) * distanceAt(d.axis, i)) / whole);
      return { output: { ...d, values } };
    }),
};
