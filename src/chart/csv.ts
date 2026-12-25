import { legend, type Dataset } from "../engine";
import type { CatalogueEntry } from "../model/catalogue";
import { dayMade, type About } from "./export";
import { tableRows } from "./table";
import { isoNamer } from "./text";

/** Without this at the start, Excel doesn't read it as UTF-8. */
const MARK = "\uFEFF";

/** A row for each time in any of the datasets, after lines that start with # and say what it is. */
export function writeCsv(datasets: Dataset[], about: About): string {
  const notes = [`Wood for Trees, ${dayMade(about)}`, about.address, ...about.sources.flatMap(sourceNotes)];
  const headings = [
    datasets[0]?.axis.kind === "frequency" ? "Harmonic" : "Time",
    ...datasets.map((d) => `${legend(d)}${d.valueUnit ? ` (${d.valueUnit})` : ""}`),
  ];
  const rows = tableRows(datasets, isoNamer).map(({ label, values }) => [label, ...values.map(numberText)]);
  const lines = [...notes.map(noteLine), ...[headings, ...rows].map((row) => row.map(quoted).join(","))];
  return `${MARK}${lines.join("\n")}\n`;
}

function sourceNotes({ name, provider, page, citation, terms, termsUrl }: CatalogueEntry): string[] {
  const notes = [`${name}: ${provider}, ${page}`];
  if (citation) notes.push(`Please cite: ${citation}`);
  if (terms) notes.push(`Terms: ${termsUrl ? `${terms}, ${termsUrl}` : terms}`);
  return notes;
}

/** Always one line, whatever is in it. */
const noteLine = (text: string) => `# ${text.replace(/\s+/g, " ")}`;

/** To 12 figures, which leaves out the rounding errors. */
const numberText = (value: number | undefined) => (value === undefined ? "" : String(Number(value.toPrecision(12))));

const quoted = (text: string) => (/[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text);
