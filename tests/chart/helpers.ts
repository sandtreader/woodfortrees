import { expect } from "vitest";
import type { About } from "../../src/chart/export";
import { monthIndex, type Axis, type Dataset } from "../../src/engine";
import type { CatalogueEntry } from "../../src/model/catalogue";

export function series(values: ArrayLike<number>, axis: Axis = { kind: "calendar", start: monthIndex(2000), step: 1 }, extra: Partial<Dataset> = {}): Dataset {
  return { sourceId: "x", name: "X", valueUnit: "°C", axis, values: Float64Array.from(values), history: [], ...extra };
}

/** The points of each unbroken line in a path that uses only M and L. */
export function lines(path: string): [number, number][][] {
  expect(path).toMatch(/^(M-?[\d.]+,-?[\d.]+(L-?[\d.]+,-?[\d.]+)*)*$/);
  return path.split("M").slice(1).map((line) => line.split("L").map((p) => p.split(",").map(Number) as [number, number]));
}

export const about: About = {
  address: "https://www.woodfortrees.org/plot/gistemp/mean:12/plot/rss",
  made: new Date("2026-12-25T23:30:00Z"),
  sources: [
    { id: "gistemp", name: "GISTEMP", provider: "NASA & friends", page: "https://nasa.example/gistemp", citation: "Lenssen, N. (2024),\n \"GISTEMP\"" },
    { id: "gistemp-dts", name: "GISTEMP land", provider: "NASA & friends", page: "https://nasa.example/land" },
    { id: "rss", name: "RSS", provider: "Remote Sensing Systems", page: "https://rss.example/", terms: "Free for research", termsUrl: "https://rss.example/terms" },
    { id: "co2", name: "CO2", provider: "NOAA", page: "https://noaa.example/", terms: "Freely available" },
  ] as CatalogueEntry[],
};

export interface XmlElement {
  name: string;
  attributes: Record<string, string>;
  /** All the text inside it. */
  text: string;
}

/** Every element, in order. Throws if it isn't well formed. */
export function readXml(xml: string): XmlElement[] {
  const elements: XmlElement[] = [];
  const open: XmlElement[] = [];
  const plain = (text: string) => {
    if (/[<>]|&(?!(amp|lt|gt|quot|#39);)/.test(text)) throw new Error(`not escaped: ${text}`);
    return text.replace(/&(amp|lt|gt|quot|#39);/g, (_, name: string) => ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" })[name]!);
  };
  let end = 0;
  for (const tag of xml.matchAll(/<(\/?)([\w-]+)((?:\s+[\w:-]+="[^"<]*")*)\s*(\/?)>/g)) {
    const text = plain(xml.slice(end, tag.index));
    for (const element of open) element.text += text;
    end = tag.index + tag[0].length;
    const [, closes, name, attributes, empty] = tag;
    if (closes) {
      if (open.pop()?.name !== name) throw new Error(`${tag[0]} closes nothing`);
      continue;
    }
    const pairs = [...attributes!.matchAll(/([\w:-]+)="([^"]*)"/g)].map((a) => [a[1]!, plain(a[2]!)]);
    const element = { name: name!, attributes: Object.fromEntries(pairs), text: "" };
    if (Object.keys(element.attributes).length !== pairs.length) throw new Error(`${tag[0]} says something twice`);
    elements.push(element);
    if (!empty) open.push(element);
  }
  if (open.length || xml.slice(end).trim()) throw new Error("not finished");
  return elements;
}
