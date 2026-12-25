import type { ModuleDefinition } from "../types";
import { perDataset, through } from "./helpers";

export const windowModule: ModuleDefinition = {
  type: "window",
  name: "Window",
  group: "Fourier",
  description: "Fades both ends to nothing (Hann window), for a cleaner spectrum. Use before Fourier.",
  ports: through,
  params: [],
  domain: "time",
  label: () => "window",
  run: (inputs) =>
    perDataset(inputs, (d) => {
      const last = d.values.length - 1;
      if (last < 1) return { output: d };
      const hann = (i: number) => (1 - Math.cos((2 * Math.PI * i) / last)) / 2;
      return { output: { ...d, values: d.values.map((v, i) => v * hann(i)) } };
    }),
};
