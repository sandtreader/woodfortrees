import { fourier } from "../fft";
import type { ModuleDefinition } from "../types";
import { perDataset, through } from "./helpers";

export const inverseFourierModule: ModuleDefinition = {
  type: "inverse-fourier",
  name: "Inverse Fourier",
  group: "Fourier",
  description: "Turns harmonics back into data over time.",
  ports: through,
  params: [],
  complex: true,
  domain: "frequency",
  label: () => "inverse Fourier",
  run: (inputs) =>
    perDataset(inputs, (d) => {
      const { axis, values, imag, ...rest } = d;
      if (axis.kind !== "frequency") return { error: "Inverse Fourier needs harmonics, so put a Fourier before it." };
      if (axis.start !== 0 || axis.step !== 1 || values.length !== axis.total) {
        return { error: "Some harmonics have been cut out, so use Low-pass or High-pass to remove waves instead." };
      }
      if (values.some(Number.isNaN)) return { error: "Some harmonics have no value, so remove the step that left gaps in them." };
      const { re } = fourier({ re: values, im: imag ?? new Float64Array(values.length) }, "inverse");
      return { output: { ...rest, axis: axis.time, values: re } };
    }),
};
