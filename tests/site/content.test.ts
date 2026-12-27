import { globSync, readFileSync } from "node:fs";
import { basename } from "node:path";
import { describe, expect, it } from "vitest";
import { createEngine, modules, monthIndex, type Dataset } from "../../src/engine";
import { readAddress } from "../../src/model/read-address";
import { methods } from "../../src/site/methods";
import { samples } from "../../src/site/samples";
import { catalogue } from "../../src/site/sources";

const files = globSync("src/{content,pages}/**/*.{md,mdx,astro}").sort();
const read = (file: string) => readFileSync(file, "utf8");
/** Every graph that a page draws or links to. */
const graphs = [
  ...samples,
  ...files.flatMap((file) => [...read(file).matchAll(/(?:<(?:Graph|LiveRate)\s[^>]*?path="|\/plot\/)([^"\s)`<$]+)/g)].map((m) => ({ path: m[1]! }))),
];

/** Made-up monthly data for any dataset, so that every step has something to work on. */
function dataset(id: string): Dataset {
  const values = Float64Array.from({ length: 2100 }, (_, i) => 1 + Math.sin(i / 7) / 2 + i / 1000);
  return { sourceId: id, name: id, valueUnit: "°C", axis: { kind: "calendar", start: monthIndex(1850), step: 1 }, values, history: [] };
}

describe("the graphs in the pages", () => {
  it("are there", () => {
    expect(graphs.length).toBeGreaterThan(40);
  });

  it.each(graphs)("$path can be drawn", ({ path }) => {
    const { graph, notices } = readAddress(path, catalogue);
    // Some notes are about versions that have ended
    expect(notices.map((n) => n.message).filter((m) => !m.includes("no longer updated"))).toEqual([]);
    const results = createEngine({ dataset }).evaluate(graph, graph.nodes.map((n) => n.id));
    const issues = [...results.values()].flatMap((r) => r.issues);
    expect(issues.filter((i) => i.severity === "error")).toEqual([]);
    expect(results.get(graph.nodes.find((n) => n.type === "graph")!.id)!.outputs.length).toBeGreaterThan(0);
  });
});

describe("links between the pages", () => {
  const ids = (file: string) => [...read(file).matchAll(/\bid[=:]\s*"?([\w-]+)/g)].map((m) => m[1]!);
  const notes = files.filter((f) => f.includes("content/notes/")).flatMap((f) => [basename(f, ".mdx"), ...ids(f)]);
  const targets: Record<string, string[]> = {
    notes,
    tutorial: ids("src/pages/tutorial.mdx"),
    references: ids("src/pages/references.astro"),
  };

  it("go to a section that is there", () => {
    for (const file of [...files, "src/app/PlotApp.tsx"]) {
      const own = file.includes("notes/") ? "notes" : basename(file).replace(/\.\w+$/, "");
      for (const [, page = own, id] of read(file).matchAll(/["(](?:\/(notes|tutorial|references)\/)?#([\w-]+)/g)) {
        expect(targets[page], `${file} links to /${page}/#${id}`).toContain(id);
      }
    }
  });

  it("lead from every graph in the app to help, and to why an old one may look different", () => {
    for (const link of ['"/tutorial/">Help<', '"/references/#modules">Method<', '"/references/#differences">Changes<']) {
      expect(read("src/app/PlotApp.tsx")).toContain(`<a href=${link}`);
    }
  });

  it("credit Paul on every page, and in the app after the links to help", () => {
    const paul = '<a href="https://sandtreader.com/">Paul Clark</a>';
    expect(read("src/layouts/Article.astro")).toContain(paul);
    expect(read("src/app/PlotApp.tsx")).toMatch(new RegExp(`>Changes</a>\\s*<span>by ${paul}</span>\\s*</nav>`));
  });

  it("have all the old notes that others may link to", () => {
    // #sat was only news
    expect(notes).toEqual(expect.arrayContaining(["wti", "trends", "baselines", "uah6", "best", "best2"]));
  });
});

describe("how the modules work things out", () => {
  it("is said for each, and for nothing else", () => {
    expect(Object.keys(methods).sort()).toEqual(modules.map((m) => m.type).sort());
  });
});
