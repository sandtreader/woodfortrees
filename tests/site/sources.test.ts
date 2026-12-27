import { describe, expect, it } from "vitest";
import { catalogue, families } from "../../src/site/sources";

const find = (id: string) => catalogue.datasets.find((d) => d.id === id)!;

describe("the datasets, for pages that are built before there is any data", () => {
  it("have what their family says, unless they say otherwise themselves", () => {
    expect(find("gistemp")).toMatchObject({ name: "GISTEMP", group: "Global temperature", unit: "°C", status: "live" });
    expect(find("gistemp-dts")).toMatchObject({ name: "GISTEMP stations", group: "Land temperature", tags: ["gistemp-land"] });
    expect(find("hadcrut4gl")).toMatchObject({ status: "retired", successor: "hadcrut5gl" });
    expect(find("wti2").sources).toEqual(["hadcrut5gl", "gistemp", "rss", "uah6.1"]);
    expect(catalogue.unsupported.map((d) => d.id)).toEqual(["wti", "jisao-pdo", "pmod"]);
  });

  it("say who each is from and what it is, and how to cite it if we know", () => {
    for (const d of catalogue.datasets) {
      expect([d.provider, d.page, d.description, d.group].every(Boolean), d.id).toBe(true);
    }
    const uncited = catalogue.datasets.filter((d) => !d.citation && !d.sources).map((d) => d.id);
    expect(uncited).toEqual(["uah5", "uah5-land"]);
  });

  it("are in families, for a list with each citation once", () => {
    expect(families.flatMap((f) => f.datasets)).toHaveLength(catalogue.datasets.length);
    const best = families.find((f) => f.datasets.some((d) => d.id === "best"))!;
    expect(best.datasets.map((d) => d.id)).toEqual(["best", "best-upper", "best-lower"]);
    // A family can have datasets with different citations, and then it is really more than one
    for (const { datasets } of families) {
      expect(new Set(datasets.map((d) => `${d.provider} ${d.citation} ${d.status}`)).size, datasets[0]!.id).toBe(1);
    }
    expect(families.every((f) => f.datasets.length > 0)).toBe(true);
  });
});
