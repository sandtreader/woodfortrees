import { curveStyle } from "./style";
import "./chart.css";

/** A short line that looks like the nth curve. */
export function Key({ n }: { n: number }) {
  return (
    <svg className="chart-key" width={20} height={10} aria-hidden="true">
      <line x1={1} x2={19} y1={5} y2={5} style={curveStyle(n)} />
    </svg>
  );
}
