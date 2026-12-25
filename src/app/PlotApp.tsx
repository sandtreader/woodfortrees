import { lazy, memo, Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { Chart } from "../chart/Chart";
import { Legend } from "../chart/Legend";
import { Table } from "../chart/Table";
import { createEngine, type Dataset } from "../engine";
import type { Catalogue, CatalogueEntry } from "../model/catalogue";
import { readDocument, toDocument } from "../model/document";
import { arrange } from "../model/layout";
import { readOldUrl, type Notice } from "../model/old-url";
import { createStore } from "../model/store";
import "./app.css";
import { createData } from "./data";
import { Split } from "./Split";
import { creditsFor, summarise } from "./summary";

// Much of the app's size, and most people only look at a graph
const Editor = lazy(() => import("../graph/Editor").then((m) => ({ default: m.Editor })));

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
  return <Plot catalogue={catalogue} path={location.pathname.replace(/^\/plot\/?/, "")} />;
}

function Plot({ catalogue, path }: { catalogue: Catalogue; path: string }) {
  const { store, notices } = useMemo(() => {
    const { graph, notices } = readOldUrl(path || DEFAULT_PATH, catalogue);
    return { store: createStore(toDocument(arrange(graph))), notices };
  }, [path, catalogue]);
  const state = useSyncExternalStore(store.subscribe, () => store.state);
  const graph = useMemo(() => readDocument(state), [state]);

  const [arrivals, setArrivals] = useState(0);
  const engine = useMemo(() => createEngine(createData(catalogue, getJson, () => setArrivals((n) => n + 1))), [catalogue]);
  // Datasets arriving changes the results too
  const results = useMemo(() => engine.evaluate(graph, graph.nodes.map((n) => n.id)), [engine, graph, arrivals]);
  const { datasets, loading, problems } = useMemo(() => summarise(graph, results), [graph, results]);

  const names = [...new Set(datasets.map((d) => d.name))].join(", ");
  useEffect(() => {
    if (names) document.title = `${names} · Wood for Trees`;
  }, [names]);

  const [asTable, setAsTable] = useState(false);
  // Someone who follows a link has come to see a graph, not to make one
  const [editing, setEditing] = useState(!path);
  // The address is no longer what is drawn once it has been edited, and the nodes show their own problems
  const shown = [...(store.canUndo ? [] : notices), ...(editing ? [] : problems.map((message) => ({ message })))];

  return (
    <div className="app">
      <header>
        <a className="home" href="/">Wood for Trees</a>
        {editing && (
          <>
            <button type="button" disabled={!store.canUndo} onClick={store.undo}>Undo</button>
            <button type="button" disabled={!store.canRedo} onClick={store.redo}>Redo</button>
          </>
        )}
        <button type="button" onClick={() => setAsTable(!asTable)}>{asTable ? "Chart" : "Table"}</button>
        <button type="button" onClick={() => setEditing(!editing)}>{editing ? "Done" : "Edit"}</button>
      </header>
      <Notices notices={shown} />
      <Split
        upper={<Results datasets={datasets} loading={loading} asTable={asTable} />}
        lower={editing && (
          <Suspense fallback={<p className="message">Loading…</p>}>
            <Editor store={store} graph={graph} catalogue={catalogue} results={results} />
          </Suspense>
        )}
      />
      <Credits entries={creditsFor(graph, catalogue)} />
    </div>
  );
}

/** Drawn again only if the curves have changed, not for every edit. */
const Results = memo(function Results({ datasets, loading, asTable }: { datasets: Dataset[]; loading: boolean; asTable: boolean }) {
  const area = useRef<HTMLDivElement>(null);
  const size = useSize(area);
  return (
    <>
      <Legend datasets={datasets} />
      <div className="area" ref={area}>
        {datasets.length === 0 && <p className="message">{loading ? "Loading…" : "There is nothing to draw."}</p>}
        {datasets.length > 0 && asTable && <Table datasets={datasets} />}
        {datasets.length > 0 && !asTable && size && <Chart datasets={datasets} width={size.width} height={size.height} />}
      </div>
    </>
  );
});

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
  if (!entries.length) return null;
  return (
    <footer>
      Data from{" "}
      {entries.map((entry, i) => (
        <span key={entry.provider}>
          {i > 0 && "; "}
          <a href={entry.page}>{entry.provider}</a>
          {entry.terms && <> ({entry.termsUrl ? <a href={entry.termsUrl}>{entry.terms}</a> : entry.terms})</>}
        </span>
      ))}
    </footer>
  );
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
