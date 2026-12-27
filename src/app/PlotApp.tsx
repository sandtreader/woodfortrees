import type { DocState } from "@sandtreader/collab/protocol";
import { lazy, memo, Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Chart } from "../chart/Chart";
import { Legend } from "../chart/Legend";
import { Table } from "../chart/Table";
import type { Dataset } from "../engine";
import { openAddress } from "../model/address";
import type { Catalogue, CatalogueEntry } from "../model/catalogue";
import { readDocument, toDocument } from "../model/document";
import type { Notice } from "../model/read-address";
import { createStore } from "../model/store";
import { writeAddress } from "../model/write-address";
import { Logo } from "../site/Logo";
import { keepAddress } from "./address-bar";
import "./app.css";
import { ExportMenu } from "./ExportMenu";
import { Split } from "./Split";
import { creditsFor, sourcesOf } from "./summary";
import { useCatalogue } from "./useCatalogue";
import { useResults } from "./useResults";
import { useSize } from "./useSize";

// Much of the app's size, and most people only look at a graph
const Editor = lazy(() => import("../graph/Editor").then((m) => ({ default: m.Editor })));

/** The page at /plot/, and at every address under it. */
export function PlotApp() {
  const catalogue = useCatalogue();
  if (!catalogue) return <p className="message">Loading…</p>;
  if (catalogue === "failed") return <p className="message">The list of datasets couldn't be loaded, so please try again later.</p>;
  return <Plot catalogue={catalogue} />;
}

/** What the browser keeps with the page, for a reload or for Back. */
interface Kept {
  editing?: boolean;
  document?: DocState;
}
const kept = (): Kept => history.state ?? {};

function Plot({ catalogue }: { catalogue: Catalogue }) {
  const { store, notices } = useMemo(() => {
    const { graph, notices } = openAddress(location.pathname, kept().document, catalogue);
    return { store: createStore(toDocument(graph)), notices };
  }, [catalogue]);
  const state = useSyncExternalStore(store.subscribe, () => store.state);
  const graph = useMemo(() => readDocument(state), [state]);
  // Edits have Undo, so Back goes to the page before and not through them
  useEffect(() => keepAddress(store, location.pathname, (address, document) => {
    history.replaceState({ ...kept(), document } satisfies Kept, "", address);
  }), [store]);

  const { results, datasets, loading, problems } = useResults(graph, catalogue);

  const names = [...new Set(datasets.map((d) => d.name))].join(", ");
  useEffect(() => {
    if (names) document.title = `${names} · Wood for Trees`;
  }, [names]);

  const [asTable, setAsTable] = useState(false);
  // Someone who follows a link has come to see a graph, not to make one
  const [editing, setEditing] = useState(() => kept().editing ?? /^\/plot\/?$/.test(location.pathname));
  useEffect(() => history.replaceState({ ...kept(), editing } satisfies Kept, ""), [editing]);
  // The address is no longer what is drawn once it has been edited, and the nodes show their own problems
  const shown = [...(store.canUndo ? [] : notices), ...(editing ? [] : problems.map((message) => ({ message })))];

  const about = () => ({
    address: `${location.origin}/plot/${writeAddress(graph)}`, made: new Date(), sources: sourcesOf(graph, catalogue),
  });

  return (
    <div className={editing ? "app is-editing" : "app"}>
      <header>
        <a className="home" href="/"><Logo /> Wood for Trees</a>
        {editing && (
          <>
            <button type="button" disabled={!store.canUndo} onClick={store.undo}>Undo</button>
            <button type="button" disabled={!store.canRedo} onClick={store.redo}>Redo</button>
          </>
        )}
        <button type="button" onClick={() => setAsTable(!asTable)}>{asTable ? "Chart" : "Table"}</button>
        <ExportMenu datasets={loading ? [] : datasets} about={about} />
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
      <footer>
        <Credits entries={creditsFor(graph, catalogue)} />
        <nav aria-label="About">
          <a href="/tutorial/">Help</a>
          <a href="/references/#modules">Method</a>
          <a href="/references/#differences">Changes</a>
          <span>by <a href="https://sandtreader.com/">Paul Clark</a></span>
        </nav>
      </footer>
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
    <p>
      Data from{" "}
      {entries.map((entry, i) => (
        <span key={entry.provider}>
          {i > 0 && "; "}
          <a href={entry.page}>{entry.provider}</a>
          {entry.terms && <> ({entry.termsUrl ? <a href={entry.termsUrl}>{entry.terms}</a> : entry.terms})</>}
        </span>
      ))}
    </p>
  );
}
