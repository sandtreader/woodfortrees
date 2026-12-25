import type { ModuleDefinition } from "../types";
import { source } from "./helpers";

export const datasetModule: ModuleDefinition = {
  type: "dataset",
  name: "Dataset",
  group: "Source",
  description: "A published dataset.",
  ports: source,
  params: [
    { name: "id", label: "Dataset", type: "dataset", default: "wti2", description: "Which dataset." },
  ],
  label: () => "",
  run(_, params, context) {
    const id = String(params.id);
    const found = context.dataset(id);
    if (found === "loading") return { outputs: [], issues: [{ severity: "pending", message: "The data is still loading." }] };
    if (found === "unavailable") {
      const message = `The data for “${id}” isn't available just now, so try again later.`;
      return { outputs: [], issues: [{ severity: "error", message }] };
    }
    if (found === "unknown") {
      return { outputs: [], issues: [{ severity: "error", message: `There is no dataset called “${id}”, so choose another.` }] };
    }
    return { outputs: [found], issues: [] };
  },
};
