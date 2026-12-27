// The datasets as fetch/sources.json has them, for pages that are built before there is any data. The app has the
// catalogue that fetch/fetch.py makes from the same file, which can also say what dates each covers and where it is.

import sources from "../../fetch/sources.json";
import type { Catalogue, CatalogueEntry } from "../model/catalogue";

/** A dataset's settings in the file, with those of its family. */
interface Settings extends Omit<CatalogueEntry, "status" | "sources"> {
  family: string;
  mean?: string[];
  retired?: boolean;
  format?: unknown;
  baseline?: unknown;
  lateAfter?: number;
}

const settings = sources.datasets.map((d) => {
  return { ...sources.families[d.family as keyof typeof sources.families], ...d } as unknown as Settings;
});

export const catalogue: Catalogue = { datasets: settings.map(toEntry), unsupported: sources.unsupported };

/** Datasets that have the same citation, provider and status, for each to be shown once. */
export const families: { datasets: CatalogueEntry[] }[] = groupFamilies();

/** Leaves out what is only for the fetcher, and the URL and version, as those may not be known until it has run. */
function toEntry({ family, format, baseline, lateAfter, url, version, mean, retired, ...about }: Settings): CatalogueEntry {
  return { ...about, ...(mean && { sources: mean }), status: retired ? "retired" : "live" };
}

/** In the order of the file. A family there can have more than one citation, say, and so be several here. */
function groupFamilies(): { datasets: CatalogueEntry[] }[] {
  const groups = new Map<string, CatalogueEntry[]>();
  catalogue.datasets.forEach((entry, i) => {
    const key = JSON.stringify([settings[i]!.family, entry.citation, entry.provider, entry.status]);
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  });
  return [...groups.values()].map((datasets) => ({ datasets }));
}
