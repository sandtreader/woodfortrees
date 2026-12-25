import { legend, type Dataset } from "../engine";
import { Key } from "./Key";
import "./chart.css";

export function Legend({ datasets }: { datasets: Dataset[] }) {
  return (
    <ul className="chart-legend">
      {datasets.map((d, n) => (
        <li key={n}>
          {datasets.length > 1 && <Key n={n} />}
          {legend(d)}
        </li>
      ))}
    </ul>
  );
}
