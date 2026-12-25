import type { ModuleDefinition } from "../types";
import { perDataset, signed, through } from "./helpers";

export const offsetModule: ModuleDefinition = {
  type: "offset",
  name: "Offset",
  group: "Transform",
  description: "Adds the same amount to every sample.",
  ports: through,
  params: [
    { name: "amount", label: "Amount", type: "number", default: 0, step: 0.01, description: "What to add. Can be negative." },
  ],
  label: (step) => signed(step.params.amount),
  run: (inputs, params) =>
    perDataset(inputs, (d) => ({ output: { ...d, values: d.values.map((v) => v + Number(params.amount)) } })),
};
