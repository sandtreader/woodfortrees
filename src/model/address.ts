import type { DocState } from "@sandtreader/collab/protocol";
import type { Catalogue } from "./catalogue";
import { readDocument, type PlacedGraph } from "./document";
import { arrange } from "./layout";
import { readAddress, type Notice } from "./read-address";

/** The graph for an address, or WTI2 if there is none in it. `saved` is the document that the browser has kept for this
 *  address, if any, which has the layout too. It is used if it makes sense. */
export function openAddress(pathname: string, saved: unknown, catalogue: Catalogue): { graph: PlacedGraph; notices: Notice[] } {
  const { graph, notices } = readAddress(pathname.replace(/^\/plot\/*/, "") || "wti2", catalogue);
  // This copes with whatever it is given
  const kept = readDocument(saved as DocState);
  const makesSense = kept.nodes.filter((n) => n.type === "graph").length === 1;
  return { graph: makesSense ? kept : arrange(graph), notices };
}
