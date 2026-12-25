import type { CalendarAxis, Dataset, FixedAxis, RunContext } from "../engine";
import type { Catalogue, CatalogueEntry } from "../model/catalogue";

/** What the fetcher writes for each dataset: see fetch/series.py. */
interface DataFile {
  axis: CalendarAxis | FixedAxis;
  /** null where there is no data. */
  values: (number | null)[];
}

/** Gives the engine its datasets, fetching each one when it is first asked for. Calls `changed` when one arrives or
 *  fails, as it is then time to evaluate the graph again. */
export function createData(
  catalogue: Catalogue,
  load: (url: string) => Promise<unknown>,
  changed: () => void,
): RunContext {
  const known = new Map<string, Dataset | "loading" | "unavailable">();

  async function fetchData(entry: CatalogueEntry): Promise<void> {
    try {
      known.set(entry.id, toDataset(entry, await load(`/datasets/${encodeURIComponent(entry.id)}.json`)));
    } catch {
      known.set(entry.id, "unavailable");
    }
    changed();
  }

  return {
    dataset(id) {
      const found = known.get(id);
      if (found) return found;
      const entry = catalogue.datasets.find((d) => d.id === id);
      if (!entry) return "unknown";
      if (entry.status === "unavailable") return "unavailable";
      known.set(id, "loading");
      void fetchData(entry);
      return "loading";
    },
  };
}

function toDataset(entry: CatalogueEntry, file: unknown): Dataset {
  if (!isDataFile(file)) throw new Error(`the file for ${entry.id} has no data in it`);
  return {
    sourceId: entry.id,
    name: entry.name,
    ...(entry.unit && { valueUnit: entry.unit }),
    ...(entry.url && { sourceUrl: entry.url }),
    referenceUrl: entry.page,
    axis: file.axis,
    values: Float64Array.from(file.values, (v) => v ?? NaN),
    history: [],
  };
}

function isDataFile(file: unknown): file is DataFile {
  const { axis, values } = (file ?? {}) as Partial<DataFile>;
  return Array.isArray(values) && (axis?.kind === "calendar" || axis?.kind === "fixed");
}
