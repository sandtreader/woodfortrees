import type { ModuleDefinition } from "../types";
import { cut, perDataset, period, span, through } from "./helpers";

export const rangeModule: ModuleDefinition = {
  type: "range",
  name: "Range",
  group: "Select",
  description: "Keeps the samples between two times, or between two harmonics.",
  ports: through,
  params: [
    { name: "from", label: "From", type: "time", default: "", description: "First to keep: a year, a date, or a harmonic. Blank for the beginning." },
    { name: "to", label: "To", type: "time", default: "", description: "Up to but not including this one. Blank for the end." },
  ],
  complex: true,
  label: (step) => span("", step.params),
  run: (inputs, params) =>
    perDataset(inputs, (d) => {
      const kept = period(d, params);
      return "error" in kept ? kept : { output: cut(d, kept.from, kept.to) };
    }),
};
