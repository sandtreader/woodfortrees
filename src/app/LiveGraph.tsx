import { useMemo, useRef } from "react";
import { Chart } from "../chart/Chart";
import { Legend } from "../chart/Legend";
import type { Dataset } from "../engine";
import type { Catalogue } from "../model/catalogue";
import { readAddress } from "../model/read-address";
import "./live-graph.css";
import { useCatalogue } from "./useCatalogue";
import { useResults } from "./useResults";
import { useSize } from "./useSize";

interface LiveGraphProps {
  /** What follows /plot/ in its address. */
  path: string;
  caption?: string;
  /** Of the chart, in px. */
  height?: number;
}

/** A graph among the text of a page. Until it is drawn, and without JavaScript, it is only a link to the app. */
export function LiveGraph({ path, caption, height = 320 }: LiveGraphProps) {
  const catalogue = useCatalogue();
  return (
    <figure className="live-graph">
      {!catalogue && <Frame height={height} message="Loading…" />}
      {catalogue === "failed" && (
        <Frame height={height} message="The list of datasets couldn't be loaded, so please try again later." />
      )}
      {typeof catalogue === "object" && <Results path={path} catalogue={catalogue} height={height} />}
      <figcaption>
        {caption && <span>{caption}</span>}
        <a href={`/plot/${path}`}>Open in the app</a>
      </figcaption>
    </figure>
  );
}

function Results({ path, catalogue, height }: { path: string; catalogue: Catalogue; height: number }) {
  // Any notices are about old datasets, and the text round the graph is there to explain those
  const graph = useMemo(() => readAddress(path, catalogue).graph, [path, catalogue]);
  const { datasets, loading, problems } = useResults(graph, catalogue);
  // Waits for them all, as each one that arrived would change the scale
  if (loading) return <Frame height={height} message="Loading…" />;
  if (!datasets.length) return <Frame height={height} message={problems.join(" ") || "There is nothing to draw."} />;
  return (
    <>
      <Frame height={height} datasets={datasets} />
      {problems.map((problem) => <p key={problem} className="live-graph-problem">{problem}</p>)}
    </>
  );
}

const NOTHING: Dataset[] = [];

/** The legend and chart, or a message that takes up the same room, so that the page doesn't jump. */
function Frame({ height, datasets = NOTHING, message }: { height: number; datasets?: Dataset[]; message?: string }) {
  const area = useRef<HTMLDivElement>(null);
  const size = useSize(area);
  return (
    <>
      <Legend datasets={datasets} />
      <div className="live-graph-area" style={{ height }} ref={area}>
        {message && <p>{message}</p>}
        {!message && size && <Chart datasets={datasets} width={size.width} height={height} />}
      </div>
    </>
  );
}
