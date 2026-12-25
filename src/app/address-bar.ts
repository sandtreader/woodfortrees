import type { DocState } from "@sandtreader/collab/protocol";
import { readDocument } from "../model/document";
import type { DocumentStore } from "../model/store";
import { writeAddress } from "../model/write-address";

/** How long to wait after the last edit, in ms. Safari allows only 100 changes of address in 30 s. */
const DELAY = 400;

/** Keeps the address in step with the document: `opened`, where it came from, until it is edited, and then one for the
 *  graph as it is now. `show` is given the document too, for the browser to keep. Returns a way to stop. */
export function keepAddress(store: DocumentStore, opened: string, show: (address: string, document: DocState) => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const unsubscribe = store.subscribe(() => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      // With nothing left to undo, it is what was opened
      show(store.canUndo ? `/plot/${writeAddress(readDocument(store.state))}` : opened, store.state);
    }, DELAY);
  });
  return () => {
    unsubscribe();
    clearTimeout(timer);
  };
}
