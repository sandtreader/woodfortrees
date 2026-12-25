import type { Dataset, ModuleDefinition } from "./types";
import { modules as allModules } from "./modules";

/** A dataset's name and what was done to it, e.g. "GISTEMP · from 1979 · mean 12". */
export function legend(dataset: Dataset, modules: ModuleDefinition[] = allModules): string {
  const labels = dataset.history.map((step) => modules.find((m) => m.type === step.module)?.label(step) ?? step.module);
  return [dataset.name, ...labels].filter((text) => text !== "").join(" · ");
}
