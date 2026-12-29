import type { ModuleDefinition } from "../types";
import { cut, perDataset, period, span, through } from "./helpers";

export const fromModule: ModuleDefinition = {
  type: "from",
  name: "From",
  group: "Select",
  description: "Keeps the samples from a time onwards, or from a harmonic.",
  ports: through,
  params: [
    {
      name: "time", label: "Time", type: "time", default: "",
      description: "First to keep: a year, a date, or a harmonic. Blank for no limit.",
    },
  ],
  complex: true,
  label: ({ params }) => span("", { from: params.time ?? "" }),
  run: (inputs, { time = "" }) =>
    perDataset(inputs, (d) => {
      const kept = period(d, { from: time });
      return "error" in kept ? kept : { output: cut(d, kept.from, kept.to) };
    }),
};
