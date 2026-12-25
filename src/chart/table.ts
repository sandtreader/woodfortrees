import type { Dataset } from "../engine";
import { placeAt, TINY } from "./place";
import { placeNamer } from "./text";

export interface TableRow {
  label: string;
  /** Each dataset's value, if it has a sample at exactly this time. */
  values: (number | undefined)[];
}

/** A row for each time, or harmonic, in any of the datasets. */
export function tableRows(datasets: Dataset[], namer = placeNamer): TableRow[] {
  const name = namer(datasets.map((d) => d.axis));
  const next = datasets.map(() => 0);
  const placeOfNext = (d: Dataset, k: number) => (next[k]! < d.values.length ? placeAt(d.axis, next[k]!) : Infinity);
  const rows: TableRow[] = [];
  for (;;) {
    const places = datasets.map(placeOfNext);
    const place = Math.min(...places);
    if (place === Infinity) return rows;
    const values = datasets.map((d, k) => {
      if (places[k]! - place > TINY) return undefined;
      const value = d.values[next[k]!++]!;
      return Number.isFinite(value) ? value : undefined;
    });
    rows.push({ label: name(place), values });
  }
}
