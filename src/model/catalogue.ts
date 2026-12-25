// What the fetcher writes: see fetch/fetch.py.

export interface CatalogueEntry {
  id: string;
  name: string;
  group: string;
  description: string;
  provider: string;
  /** The provider's page about it. */
  page: string;
  /** Where the data comes from. Absent for one we work out ourselves. */
  url?: string;
  unit?: string;
  version?: string;
  citation?: string;
  terms?: string;
  termsUrl?: string;
  /** Other names for it in old addresses. */
  tags?: string[];
  /** Id of the dataset that replaces it. */
  successor?: string;
  /** Late: overdue at the source. Retired: published, but no longer updated. Unavailable: never fetched. */
  status: "live" | "late" | "retired" | "unavailable";
  /** First and last samples, e.g. "1850-01" or "1978-11-16". Absent if unavailable. */
  start?: string;
  end?: string;
  samples?: number;
  /** For an average: the ids of what it is made from. */
  sources?: string[];
}

/** One the old site had and we don't. */
export interface Unsupported {
  id: string;
  name: string;
  successor?: string;
  reason: string;
}

export interface Catalogue {
  datasets: CatalogueEntry[];
  unsupported: Unsupported[];
}

/** The dataset with this id, or with this as one of its old names. */
export function findDataset(catalogue: Catalogue, name: string): CatalogueEntry | undefined {
  return catalogue.datasets.find((d) => d.id === name) ?? catalogue.datasets.find((d) => d.tags?.includes(name));
}
