import { useMemo } from "react";
import type { Catalogue } from "../model/catalogue";
import { readAddress } from "../model/read-address";
import { perCentury } from "./summary";
import { useCatalogue } from "./useCatalogue";
import { useResults } from "./useResults";

/** Reads well in a sentence, such as "currently at this rate", when there is no figure to give. */
const NO_FIGURE = "at this rate";

/** The slope of a graph's trend among the text of a page, as a link to that graph. `path` is what follows /plot/ in its
 *  address. */
export function LiveRate({ path }: { path: string }) {
  const catalogue = useCatalogue();
  return (
    <a href={`/plot/${path}`}>
      {typeof catalogue === "object" ? <Rate path={path} catalogue={catalogue} /> : NO_FIGURE}
    </a>
  );
}

function Rate({ path, catalogue }: { path: string; catalogue: Catalogue }) {
  const graph = useMemo(() => readAddress(path, catalogue).graph, [path, catalogue]);
  const { datasets, loading } = useResults(graph, catalogue);
  // Waits for them all, as the trend of only some could be a different figure
  return (!loading && perCentury(datasets)) || NO_FIGURE;
}
