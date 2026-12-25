import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Chart } from "../chart/Chart";
import { Legend } from "../chart/Legend";
import { Table } from "../chart/Table";
import { createEngine, type Graph, type NodeResult } from "../engine";
import type { Catalogue, CatalogueEntry } from "../model/catalogue";
import { readOldUrl, type Notice } from "../model/old-url";
import "./app.css";
import { createData } from "./data";

/** What an address with no graph in it shows. */
const DEFAULT_PATH = "wti2";

/** The page at /plot/, and at every address under it. */
export function PlotApp() {
  const [catalogue, setCatalogue] = useState<Catalogue | "failed">();
  useEffect(() => {
    getJson("/datasets/catalogue.json").then((found) => setCatalogue(found as Catalogue), () => setCatalogue("failed"));
  }, []);

  if (!catalogue) return <p className="message">Loading…</p>;
  if (catalogue === "failed") return <p className="message">The list of datasets couldn't be loaded, so please try again later.</p>;
  return <Plot catalogue={catalogue} path={location.pathname.replace(/^\/plot\/?/, "") || DEFAULT_PATH} />;
}

function Plot({ catalogue, path }: { catalogue: Catalogue; path: string }) {
  const [arrivals, setArrivals] = useState(0);
  const [asTable, setAsTable] = useState(false);
  const { graph, notices } = useMemo(() => readOldUrl(path, catalogue), [path, catalogue]);
  const engine = useMemo(() => createEngine(createData(catalogue, getJson, () => setArrivals((n) => n + 1))), [catalogue]);
  // Datasets arriving is what changes the results
  const results = useMemo(() => engine.evaluate(graph), [engine, graph, arrivals]);
  const { datasets, loading, problems } = useMemo(() => summarise(graph, results), [graph, results]);

  const names = [...new Set(datasets.map((d) => d.name))].join(", ");
  useEffect(() => {
    if (names) document.title = `${names} · Wood for Trees`;
  }, [names]);

  const area = useRef<HTMLDivElement>(null);
  const size = useSize(area);

  return (
    <div className="app">
      <header>
        <a className="home" href="/">Wood for Trees</a>
        <button type="button" aria-pressed={asTable} onClick={() => setAsTable(!asTable)}>{asTable ? "Chart" : "Table"}</button>
      </header>
      <Notices notices={[...notices, ...problems.map((message) => ({ message }))]} />
      <Legend datasets={datasets} />
      <div className="area" ref={area}>
        {datasets.length === 0 && <p className="message">{loading ? "Loading…" : "There is nothing to draw."}</p>}
        {datasets.length > 0 && asTable && <Table datasets={datasets} />}
        {datasets.length > 0 && !asTable && size && <Chart datasets={datasets} width={size.width} height={size.height} />}
      </div>
      <Credits entries={entriesIn(graph, catalogue)} />
    </div>
  );
}

function Notices({ notices }: { notices: Notice[] }) {
  if (!notices.length) return null;
  return (
    <ul className="notices" role="status">
      {notices.map(({ message, link }) => (
        <li key={message}>
          {message} {link && <a href={link.path}>{link.text}</a>}
        </li>
      ))}
    </ul>
  );
}

/** Who the data comes from, as most of their terms ask. */
function Credits({ entries }: { entries: CatalogueEntry[] }) {
  const providers = new Map(entries.map((e) => [e.provider, e]));
  if (!providers.size) return null;
  return (
    <footer>
      Data from{" "}
      {[...providers.values()].map((entry, i) => (
        <span key={entry.provider}>
          {i > 0 && "; "}
          <a href={entry.page}>{entry.provider}</a>
          {entry.terms && <> ({entry.termsUrl ? <a href={entry.termsUrl}>{entry.terms}</a> : entry.terms})</>}
        </span>
      ))}
    </footer>
  );
}

function summarise(graph: Graph, results: Map<string, NodeResult>) {
  const drawn = graph.nodes.filter((n) => n.type === "graph").flatMap((n) => results.get(n.id)?.outputs ?? []);
  const issues = [...results.values()].flatMap((r) => r.issues);
  const problems = issues
    .filter((i) => i.severity !== "pending")
    .map((i) => (i.dataset ? `${i.dataset}: ${i.message}` : i.message));
  return { datasets: drawn, loading: issues.some((i) => i.severity === "pending"), problems: [...new Set(problems)] };
}

/** The datasets in a graph, with an average's sources in its place. */
function entriesIn(graph: Graph, catalogue: Catalogue): CatalogueEntry[] {
  const find = (id: string) => catalogue.datasets.filter((d) => d.id === id);
  return graph.nodes
    .filter((n) => n.type === "dataset")
    .flatMap((n) => find(String(n.params.id)))
    .flatMap((entry) => (entry.sources ? entry.sources.flatMap(find) : [entry]));
}

async function getJson(url: string): Promise<unknown> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} from ${url}`);
  return response.json();
}

/** The size of an element in whole px, kept up to date. */
function useSize(element: RefObject<HTMLElement | null>) {
  const [size, setSize] = useState<{ width: number; height: number }>();
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      setSize({ width: Math.floor(width), height: Math.floor(height) });
    });
    observer.observe(element.current!);
    return () => observer.disconnect();
  }, [element]);
  return size;
}
