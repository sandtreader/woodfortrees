import { useEffect, useState } from "react";
import type { Catalogue } from "../model/catalogue";
import { load } from "./load";

/** The list of datasets, or undefined until it arrives. */
export function useCatalogue(): Catalogue | "failed" | undefined {
  const [catalogue, setCatalogue] = useState<Catalogue | "failed">();
  useEffect(() => {
    load("/datasets/catalogue.json").then((found) => setCatalogue(found as Catalogue), () => setCatalogue("failed"));
  }, []);
  return catalogue;
}
