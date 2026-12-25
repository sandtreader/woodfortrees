import { Fragment, memo, useMemo, useState, type FocusEvent, type KeyboardEvent, type PointerEvent } from "react";
import { legend, type Dataset } from "../engine";
import { Key } from "./Key";
import { dotsAt, layoutChart, nextSample, readingAt, type ChartLayout, type Reading } from "./layout";
import { curveStyle, seriesColour } from "./style";
import "./chart.css";

/** Between the tooltip and the pointer, in px. */
const CLEAR = 16;

interface ChartProps {
  datasets: Dataset[];
  /** px */
  width: number;
  height: number;
}

export function Chart({ datasets, width, height }: ChartProps) {
  const layout = useMemo(() => layoutChart(datasets, width, height), [datasets, width, height]);
  const label = useMemo(() => layout && describe(datasets, layout), [datasets, layout]);
  // Where the reader is looking, in px. `pointer` is absent if they got there by keyboard.
  const [look, setLook] = useState<{ x: number; pointer?: number }>();

  if (!layout) {
    return (
      <div className="chart" style={{ width, height }}>
        <svg width={width} height={height} role="img" aria-label="Empty graph" />
      </div>
    );
  }

  const { plot } = layout;
  const reading = look && readingAt(datasets, layout, look.x);
  const hide = () => setLook(undefined);

  const followPointer = (event: PointerEvent<SVGSVGElement>) => {
    const x = event.clientX - event.currentTarget.getBoundingClientRect().left;
    setLook({ x, pointer: x });
  };
  // A finger has to leave the chart to let the reader see it
  const leave = (event: PointerEvent) => event.pointerType !== "touch" && hide();
  const focus = (event: FocusEvent<SVGSVGElement>) => {
    if (!look && event.currentTarget.matches(":focus-visible")) setLook({ x: plot.right });
  };

  const step = (direction: 1 | -1, far: boolean) => {
    if (!reading) return plot.right;
    const next = nextSample(datasets, layout, reading.x, direction);
    const leap = far ? (plot.right - plot.left) / 10 : 0;
    // The next sample may be further than a leap
    return direction * Math.max(direction * next, direction * reading.x + leap);
  };
  const press = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Escape") return hide();
    let x: number;
    if (event.key === "ArrowLeft") x = step(-1, event.shiftKey);
    else if (event.key === "ArrowRight") x = step(1, event.shiftKey);
    else if (event.key === "Home") x = plot.left;
    else if (event.key === "End") x = plot.right;
    else return;
    event.preventDefault();
    setLook({ x });
  };

  return (
    <div className="chart" style={{ width, height }}>
      <svg
        width={width} height={height} role="img" aria-label={label} tabIndex={0}
        onPointerDown={followPointer} onPointerMove={followPointer} onPointerLeave={leave} onPointerCancel={hide}
        onFocus={focus} onBlur={hide} onKeyDown={press}
      >
        <Drawing layout={layout} />
        {reading && (
          <>
            <line className="chart-crosshair" x1={reading.x} x2={reading.x} y1={plot.top} y2={plot.bottom} />
            {dotsAt(datasets, layout, reading.x).map((dot, n) => {
              const fill = seriesColour(n);
              return dot && <circle key={n} className="chart-dot" cx={dot.x} cy={dot.y} r={5} style={{ fill }} />;
            })}
          </>
        )}
      </svg>
      {/* Always there, so that screen readers notice when it changes */}
      <div aria-live={look?.pointer === undefined ? "polite" : "off"}>
        {reading && (
          <Tooltip datasets={datasets} layout={layout} reading={reading} pointer={look.pointer} width={width} />
        )}
      </div>
    </div>
  );
}

function describe(datasets: Dataset[], layout: ChartLayout): string {
  const [from, to] = [layout.plot.left, layout.plot.right].map((x) => readingAt(datasets, layout, x)?.label);
  return `Graph of ${datasets.map((d) => legend(d)).join("; ")}. ${from} to ${to}. Use the arrow keys to read values.`;
}

/** Everything that stays put as the pointer moves. */
const Drawing = memo(function Drawing({ layout }: { layout: ChartLayout }) {
  const { kind, plot, xTicks, yTicks, unit, zero, curves } = layout;
  const { left, top, right, bottom } = plot;
  return (
    <>
      {yTicks.map(({ at, label }) => (
        <Fragment key={at}>
          <line className="chart-grid" x1={left} x2={right} y1={at} y2={at} />
          <text x={left - 8} y={at} dy="0.35em" textAnchor="end">{label}</text>
        </Fragment>
      ))}
      {xTicks.map(({ at, label }) => (
        <Fragment key={at}>
          <line className="chart-grid" x1={at} x2={at} y1={top} y2={bottom} />
          <text x={at} y={bottom + 18} textAnchor="middle">{label}</text>
        </Fragment>
      ))}
      {zero !== undefined && <line className="chart-axis" x1={left} x2={right} y1={zero} y2={zero} />}
      <line className="chart-axis" x1={left} x2={left} y1={top} y2={bottom} />
      <line className="chart-axis" x1={left} x2={right} y1={bottom} y2={bottom} />
      {unit && <text x={6} y={14}>{unit}</text>}
      {kind === "frequency" && <text x={(left + right) / 2} y={bottom + 37} textAnchor="middle">Harmonic</text>}
      {curves.map((path, n) => path && <path key={n} className="curve" d={path} style={curveStyle(n)} />)}
    </>
  );
});

interface TooltipProps {
  datasets: Dataset[];
  layout: ChartLayout;
  reading: Reading;
  pointer: number | undefined;
  width: number;
}

/** Goes beside the crosshair and pointer, on whichever side has more room. */
function Tooltip({ datasets, layout, reading, pointer = reading.x, width }: TooltipProps) {
  const { plot, valueText } = layout;
  const before = Math.min(reading.x, pointer) - CLEAR;
  const after = width - Math.max(reading.x, pointer) - CLEAR;
  const side = after >= before ? { left: width - after, maxWidth: after } : { right: width - before, maxWidth: before };
  return (
    <div className="chart-tooltip" style={{ top: plot.top, maxHeight: plot.bottom - plot.top, ...side }}>
      <div className="chart-tooltip-label">{reading.label}</div>
      {datasets.map((d, n) => {
        const value = reading.values[n];
        return (
          <Fragment key={n}>
            <Key n={n} />
            {value === undefined ? <span>no data</span> : <strong>{[valueText(value), d.valueUnit].join(" ")}</strong>}
            <span className="chart-tooltip-name">{legend(d)}</span>
          </Fragment>
        );
      })}
    </div>
  );
}
