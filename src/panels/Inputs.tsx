import { Key } from "../chart/Key";
import { legend, type GraphEdge, type NodeResult } from "../engine";
import { curvesByWire } from "../graph/curves";
import { carriedText } from "../graph/text";
import type { Catalogue } from "../model/catalogue";
import { wiresInto, type PlacedGraph, type PlacedNode } from "../model/document";
import { reorder } from "../model/edits";
import type { DocumentStore } from "../model/store";

interface InputsProps {
  node: PlacedNode;
  graph: PlacedGraph;
  store: DocumentStore;
  catalogue: Catalogue;
  results: Map<string, NodeResult>;
}

/** The wires into a node, if there is more than one, to put them in order. */
export function Inputs({ node, graph, store, catalogue, results }: InputsProps) {
  const wires = wiresInto(graph, node.id);
  if (wires.length < 2) return null;
  const isGraph = node.type === "graph";
  const curves = isGraph ? curvesByWire(graph, results) : undefined;

  function move(wire: GraphEdge, by: -1 | 1) {
    const change = reorder(store.state, wire.id, by);
    if (change) store.commit(change);
  }

  return (
    <section className="inputs">
      <h3>{isGraph ? "Curves" : "Inputs"}</h3>
      <ol>
        {wires.map((wire, i) => {
          const source = graph.nodes.find((n) => n.id === wire.source);
          const text = carriedText(results.get(wire.source)?.outputs ?? [], source, catalogue);
          const drawn = curves?.get(wire.id) ?? [];
          return (
            <li key={wire.id} className={wire.disabled ? "is-off" : undefined}>
              <div className="input-text">
                {drawn.map(({ dataset, n }) => <p key={n}><Key n={n} /> {legend(dataset)}</p>)}
                {!drawn.length && <p>{text}</p>}
                {wire.disabled && <p className="input-off">Off</p>}
              </div>
              <button type="button" aria-label={`Move ${text} up`} disabled={i === 0} onClick={() => move(wire, -1)}>
                ↑
              </button>
              <button
                type="button" aria-label={`Move ${text} down`} disabled={i === wires.length - 1}
                onClick={() => move(wire, 1)}
              >
                ↓
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
