import { fourier } from "../fft";
import type { Issue, ModuleDefinition } from "../types";
import { perDataset, through } from "./helpers";

export const fourierModule: ModuleDefinition = {
  type: "fourier",
  name: "Fourier",
  group: "Fourier",
  description: "Splits the data into waves. Harmonic 0 is the mean, 1 is one wave over the whole length, and so on.",
  ports: through,
  params: [],
  complex: true,
  domain: "time",
  label: () => "Fourier",
  run(inputs) {
    const warnings: Issue[] = [];
    const { outputs, issues } = perDataset(inputs, (d) => {
      const { axis, values } = d;
      if (axis.kind !== "calendar" && axis.kind !== "fixed") {
        return { error: "Fourier needs evenly spaced samples, so choose a dataset that has them, such as a monthly one." };
      }
      if (values.every(Number.isNaN)) return { error: "There is no data here to transform, so choose a different dataset or period." };
      if (values.some(Number.isNaN)) {
        const message =
          "Fourier can't work with gaps, so they were filled with straight lines; if they are long, leave them out with From or To.";
        warnings.push({ severity: "warning", message, dataset: d.name });
      }
      const { re, im } = fourier({ re: bridge(values), im: new Float64Array(values.length) }, "forward");
      const frequency = { kind: "frequency" as const, start: 0, step: 1, total: values.length, time: axis };
      return { output: { ...d, axis: frequency, values: re, imag: im } };
    });
    return { outputs, issues: [...warnings, ...issues] };
  },
};

/** Fills gaps with straight lines, and at the ends with the nearest value. There must be at least one value. */
function bridge(values: Float64Array): Float64Array {
  const filled = values.slice();
  let before = -1;
  for (let i = 0; i <= values.length; i++) {
    if (Number.isNaN(values[i])) continue;
    // Past either end there is nothing, so use the value on the other side.
    const left = values[before] ?? values[i]!;
    const right = values[i] ?? left;
    for (let k = before + 1; k < i; k++) filled[k] = left + ((right - left) * (k - before)) / (i - before);
    before = i;
  }
  return filled;
}
