import type { ModuleDefinition } from "../types";
import { perDataset, through } from "./helpers";

export const logModule: ModuleDefinition = {
  type: "log",
  name: "Log",
  group: "Transform",
  description: "Logarithm to base 10. Zero and below have none, so become gaps.",
  ports: through,
  params: [],
  label: () => "log",
  run: (inputs) =>
    perDataset(inputs, ({ valueUnit, ...rest }) => ({
      output: { ...rest, values: rest.values.map((v) => (v > 0 ? Math.log10(v) : NaN)) },
    })),
};
