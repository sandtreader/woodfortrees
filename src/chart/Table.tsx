import { useMemo, useState } from "react";
import { legend, type Dataset } from "../engine";
import { tableRows } from "./table";
import { thousands, valueText } from "./text";
import "./chart.css";

const PAGE = 500;

export function Table({ datasets }: { datasets: Dataset[] }) {
  const rows = useMemo(() => tableRows(datasets), [datasets]);
  const [limit, setLimit] = useState(PAGE);
  const shown = Math.min(limit, rows.length);
  return (
    <div className="chart-table" role="region" aria-label="Table of values" tabIndex={0}>
      <table>
        <thead>
          <tr>
            <th scope="col">{datasets[0]?.axis.kind === "frequency" ? "Frequency" : "Time"}</th>
            {datasets.map((d, n) => (
              <th key={n} scope="col">
                {legend(d)}
                {d.valueUnit && ` (${d.valueUnit})`}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, shown).map(({ label, values }, i) => (
            <tr key={i}>
              <th scope="row">{label}</th>
              {values.map((value, n) => <td key={n}>{value !== undefined && valueText(value)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      {shown < rows.length && (
        <p>
          <button type="button" onClick={() => setLimit(shown + PAGE)}>Show {PAGE} more</button>
          {thousands(String(shown))} of {thousands(String(rows.length))} rows
        </p>
      )}
    </div>
  );
}
