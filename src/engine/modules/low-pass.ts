import { positionAt } from "../axis";
import type { Dataset, ModuleDefinition, ModuleOutput } from "../types";
import { perDataset, through } from "./helpers";

export const lowPassModule: ModuleDefinition = {
  type: "low-pass",
  name: "Low-pass",
  group: "Fourier",
  description: "Removes the faster waves, above a harmonic.",
  ports: through,
  params: [
    { name: "harmonic", label: "Harmonic", type: "integer", default: 25, min: 0, description: "Highest harmonic to keep." },
  ],
  complex: true,
  domain: "frequency",
  label: (step) => `low-pass ${step.params.harmonic}`,
  run(inputs, params) {
    const highest = Number(params.harmonic);
    return keepHarmonics(inputs, (k, total) => k <= highest || k >= total - highest);
  },
};

/** Sets the other harmonics to zero. A transform's second half mirrors its first, so `keep` must keep both of a pair,
 *  `k` and `total - k`. */
export function keepHarmonics(inputs: Dataset[], keep: (k: number, total: number) => boolean): ModuleOutput {
  return perDataset(inputs, (d) => {
    const { axis } = d;
    if (axis.kind !== "frequency") return { error: "This needs harmonics, so put a Fourier before it." };
    // By harmonic, not index, because a Range may have cut some out
    const filter = (values: Float64Array) => values.map((v, i) => (keep(positionAt(axis, i), axis.total) ? v : 0));
    return { output: { ...d, values: filter(d.values), ...(d.imag && { imag: filter(d.imag) }) } };
  });
}
