import { sliceAxis, strideAxis } from "../axis";
import type { ModuleDefinition } from "../types";
import { meanIfHalf, perDataset, tally, through } from "./helpers";

export const compressModule: ModuleDefinition = {
  type: "compress",
  name: "Compress",
  group: "Averaging",
  description: "Replaces each group of samples with their average. An incomplete group at the end is left out.",
  ports: through,
  params: [
    { name: "samples", label: "Samples", type: "integer", default: 12, min: 1, description: "How many samples in a group." },
  ],
  label: (step) => `compress ${step.params.samples}`,
  run(inputs, params) {
    const n = Number(params.samples);
    return perDataset(inputs, (d) => {
      const groups = Math.floor(d.values.length / n);
      const values = Float64Array.from({ length: groups }, (_, g) => {
        const { sum, present } = tally(d.values.subarray(g * n, (g + 1) * n));
        return meanIfHalf(sum, present, n);
      });
      return { output: { ...d, axis: strideAxis(sliceAxis(d.axis, 0, groups * n), n), values } };
    });
  },
};
