import type { Dataset, Issue, ModuleDefinition } from "../types";
import { sink } from "./helpers";

export const graphModule: ModuleDefinition = {
  type: "graph",
  name: "Graph",
  group: "Output",
  description: "Draws every dataset it is given.",
  ports: sink,
  params: [],
  complex: true,
  label: () => "",
  run(inputs) {
    const outputs: Dataset[] = [];
    const issues: Issue[] = [];
    const isSpectrum = (d: Dataset) => d.axis.kind === "frequency";
    for (const d of inputs) {
      if (isSpectrum(d) !== isSpectrum(inputs[0]!)) {
        const message = "Harmonics and data over time can't share a graph, and the first dataset decides which, so remove one kind.";
        issues.push({ severity: "error", message, dataset: d.name });
        continue;
      }
      if (d.imag) {
        const message = "Only the real part of each harmonic is drawn, so put a Magnitude before the graph to see their full size.";
        issues.push({ severity: "warning", message, dataset: d.name });
      }
      outputs.push(d);
    }
    return { outputs, issues };
  },
};
