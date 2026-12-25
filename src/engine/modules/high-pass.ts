import type { ModuleDefinition } from "../types";
import { through } from "./helpers";
import { keepHarmonics } from "./low-pass";

export const highPassModule: ModuleDefinition = {
  type: "high-pass",
  name: "High-pass",
  group: "Fourier",
  description: "Removes the slower waves, below a harmonic.",
  ports: through,
  params: [
    { name: "harmonic", label: "Harmonic", type: "integer", default: 1, min: 0, description: "Lowest harmonic to keep." },
  ],
  complex: true,
  domain: "frequency",
  label: (step) => `high-pass ${step.params.harmonic}`,
  run(inputs, params) {
    const lowest = Number(params.harmonic);
    return keepHarmonics(inputs, (k, total) => k >= lowest && k <= total - lowest);
  },
};
