import type { ModuleDefinition } from "../types";
import { cut, perDataset, period, span, through } from "./helpers";

export const toModule: ModuleDefinition = {
  type: "to",
  name: "To",
  group: "Select",
  description: "Keeps the samples up to a time, or up to a harmonic.",
  ports: through,
  params: [
    {
      name: "time", label: "Time", type: "time", default: "",
      description: "Up to but not including this one: a year, a date, or a harmonic. Blank for no limit.",
    },
  ],
  complex: true,
  label: ({ params }) => span("", { to: params.time ?? "" }),
  run: (inputs, { time = "" }) =>
    perDataset(inputs, (d) => {
      const kept = period(d, { to: time });
      return "error" in kept ? kept : { output: cut(d, kept.from, kept.to) };
    }),
};
