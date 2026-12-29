import { useId, type ReactNode } from "react";
import { DAY_MS, timeText } from "../chart/text";
import { monthIndex } from "../engine";
import { findDataset, type Catalogue, type CatalogueEntry } from "../model/catalogue";

const RETIRED = "No longer updated";

interface DatasetFieldProps {
  /** Id, or an old name. */
  value: string;
  catalogue: Catalogue;
  onChange: (id: string) => void;
}

/** A choice of datasets, and about the one that is chosen. */
export function DatasetField({ value, catalogue, onChange }: DatasetFieldProps) {
  const id = useId();
  const entry = findDataset(catalogue, value);
  return (
    <>
      <div className="field">
        <label htmlFor={id}>Dataset</label>
        <div className="field-value">
          <select id={id} value={entry?.id ?? value} onChange={(e) => onChange(e.target.value)}>
            {!entry && <option value={value}>{value}</option>}
            <DatasetOptions catalogue={catalogue} />
          </select>
        </div>
      </div>
      {entry && <Details entry={entry} catalogue={catalogue} onChange={onChange} />}
    </>
  );
}

interface DatasetOptionsProps {
  catalogue: Catalogue;
  /** More options, to go before the datasets that are retired. */
  children?: ReactNode;
}

/** Every dataset, for a <select>: groups in the catalogue's order, then those that are retired. */
export function DatasetOptions({ catalogue: { datasets }, children }: DatasetOptionsProps) {
  const current = datasets.filter((d) => d.status !== "retired");
  const retired = datasets.filter((d) => d.status === "retired");
  return (
    <>
      {[...new Set(current.map((d) => d.group))].map((group) => (
        <OptionGroup key={group} label={group} entries={current.filter((d) => d.group === group)} />
      ))}
      {children}
      {retired.length > 0 && <OptionGroup label={RETIRED} entries={retired} />}
    </>
  );
}

function OptionGroup({ label, entries }: { label: string; entries: CatalogueEntry[] }) {
  return (
    <optgroup label={label}>
      {entries.map((e) => <option key={e.id} value={e.id} disabled={e.status === "unavailable"}>{e.name}</option>)}
    </optgroup>
  );
}

interface DetailsProps {
  entry: CatalogueEntry;
  catalogue: Catalogue;
  onChange: (id: string) => void;
}

/** Says if a dataset is retired, and offers its successor. Nothing if it isn't. */
export function RetiredNote({ entry: { status, successor }, catalogue, onChange }: DetailsProps) {
  if (status !== "retired") return null;
  const next = successor === undefined ? undefined : catalogue.datasets.find((d) => d.id === successor);
  return (
    <p className="retired">
      {RETIRED}. {next && <button type="button" onClick={() => onChange(next.id)}>Use {next.name} instead</button>}
    </p>
  );
}

function Details(props: DetailsProps) {
  const { entry } = props;
  const { start, end, terms, termsUrl } = entry;
  return (
    <div className="dataset-details">
      <RetiredNote {...props} />
      <p>{entry.description}</p>
      {start && end && <p>{dateText(start)} to {dateText(end)}</p>}
      <p>From <Link to={entry.page}>{entry.provider}</Link></p>
      {entry.citation && <p>{entry.citation}</p>}
      {terms && <p>{termsUrl ? <Link to={termsUrl}>{terms}</Link> : terms}</p>}
    </div>
  );
}

/** In a new tab, as leaving the page would lose the graph. */
function Link({ to, children }: { to: string; children: string }) {
  return <a href={to} target="_blank" rel="noreferrer">{children}</a>;
}

/** "Jan 1979" for "1979-01", or "16 Nov 1978" for "1978-11-16". */
function dateText(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  if (day) return timeText({ kind: "fixed", start: Date.parse(date), step: DAY_MS }, 0);
  return timeText({ kind: "calendar", start: monthIndex(year!, month), step: 1 }, 0);
}
