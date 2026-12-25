import type { Dataset } from "../engine";
import type { CatalogueEntry } from "../model/catalogue";

/** Characters in the name of a file, without its extension. */
const LONGEST = 80;

/** What an exported file says about itself. */
export interface About {
  /** The whole of the graph's address. */
  address: string;
  made: Date;
  /** Every dataset that is drawn. */
  sources: CatalogueEntry[];
}

/** Such as "2026-12-25". */
export function dayMade({ made }: About): string {
  return made.toISOString().slice(0, 10);
}

/** Such as "woodfortrees-gistemp-rss.png". */
export function fileName(datasets: Dataset[], extension: string): string {
  const names = [...new Set(datasets.map((d) => d.name))].join(" ");
  // Which also turns the small 2 of CO₂ into a plain one
  const words = names.normalize("NFKD").toLowerCase().match(/[a-z0-9]+(\.[a-z0-9]+)*/g) ?? [];
  let name = "woodfortrees";
  for (const word of words) {
    if (name.length + word.length >= LONGEST) break;
    name += `-${word}`;
  }
  return `${name}.${extension}`;
}
