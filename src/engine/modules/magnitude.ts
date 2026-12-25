import type { ModuleDefinition } from "../types";
import { perDataset, through } from "./helpers";

export const magnitudeModule: ModuleDefinition = {
  type: "magnitude",
  name: "Magnitude",
  group: "Fourier",
  description: "The size of each harmonic, for plotting a spectrum.",
  ports: through,
  params: [],
  complex: true,
  domain: "frequency",
  label: () => "magnitude",
  run: (inputs) =>
    perDataset(inputs, (d) => {
      const { imag, ...rest } = d;
      return { output: { ...rest, values: d.values.map((v, i) => Math.hypot(v, imag?.[i] ?? 0)) } };
    }),
};
