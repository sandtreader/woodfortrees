// Draws the chart for other programs, which know nothing of our CSS and may not be browsers.

import { legend, type Dataset } from "../engine";
import type { CatalogueEntry } from "../model/catalogue";
import { dayMade, type About } from "./export";
import { frameOf, layoutChart } from "./layout";
import { seriesDashes } from "./style";

/** The light colours from site.css, as a picture can't use those. */
export const COLOURS = {
  surface: "#ffffff",
  ink: "#1d1d1b",
  muted: "#666661",
  grid: "#e7e7e4",
  axis: "#c2c2bd",
  series: ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"],
};

// All in px
const WIDTH = 1200;
const CHART_HEIGHT = 600;
/** Round the edge of the picture, but not beside the chart, which has its own. */
const MARGIN = 16;
const ROOM = WIDTH - 2 * MARGIN;
const LEGEND = { size: 14, line: 22, key: 20, afterKey: 8, afterName: 20, below: 6 };
const CREDITS = { size: 12, line: 17 };

/** Something that goes across the whole picture, drawn as if it were at the top. */
interface Band {
  height: number;
  elements: string[];
}

/** The chart, legend and credits as a picture that stands alone. */
export function writeSvg(datasets: Dataset[], about: About): string {
  let height = MARGIN;
  const bands = [legendBand(datasets), chartBand(datasets), creditsBand(about)].map((band) => {
    const group = element("g", { transform: `translate(0 ${height})` }, band.elements);
    height += band.height;
    return group;
  });
  height += MARGIN;
  const size = { width: WIDTH, height };
  const root = { xmlns: "http://www.w3.org/2000/svg", ...size, viewBox: `0 0 ${WIDTH} ${height}` };
  return element("svg", { ...root, "font-family": "Arial, Helvetica, sans-serif" }, [
    element("rect", { ...size, fill: COLOURS.surface }),
    element("title", {}, datasets.map((d) => legend(d)).join("; ") || "Empty graph"),
    element("desc", {}, `Wood for Trees, ${dayMade(about)}, ${about.address}`),
    ...bands,
  ]);
}

/** As many names to a row as fit, each after its key if there is more than one. */
function legendBand(datasets: Dataset[]): Band {
  const { size, line, key, afterKey, afterName, below } = LEGEND;
  const indent = datasets.length > 1 ? key + afterKey : 0;
  let x = MARGIN;
  let middle = line / 2;
  const elements = datasets.flatMap((d, n) => {
    const name = cutToFit(legend(d), size, ROOM - indent);
    const width = indent + textWidth(name, size);
    if (x > MARGIN && x + width > MARGIN + ROOM) {
      x = MARGIN;
      middle += line;
    }
    const text = element("text", { x: x + indent, y: middle + 5, "font-size": size, fill: COLOURS.ink }, name);
    const ends = { x1: x + 1, x2: x + key - 1, y1: middle, y2: middle };
    x += width + afterName;
    return indent ? [element("line", { ...ends, ...curveLook(n) }), text] : [text];
  });
  return { height: datasets.length ? middle + line / 2 + below : 0, elements };
}

/** The same as `Drawing` in Chart.tsx, with what chart.css says. */
function chartBand(datasets: Dataset[]): Band {
  const layout = layoutChart(datasets, WIDTH, CHART_HEIGHT);
  if (!layout) return { height: CHART_HEIGHT, elements: [] };
  const { lines, labels } = frameOf(layout);
  const elements = [
    ...lines.map(({ kind, ...ends }) =>
      element("line", { ...ends, stroke: COLOURS[kind], "stroke-width": 1, "shape-rendering": "crispEdges" })),
    ...labels.map(({ text, x, y, anchor }) =>
      element("text", { x, y, "text-anchor": anchor, "font-size": 12, fill: COLOURS.muted }, text)),
    ...layout.curves.flatMap((d, n) => (d ? [element("path", { d, fill: "none", ...curveLook(n) })] : [])),
  ];
  return { height: CHART_HEIGHT, elements };
}

function curveLook(n: number): Attributes {
  return {
    stroke: COLOURS.series[n % COLOURS.series.length], "stroke-width": 2, "stroke-dasharray": seriesDashes(n),
    "stroke-linecap": "round", "stroke-linejoin": "round",
  };
}

function creditsBand(about: About): Band {
  const { size, line } = CREDITS;
  const credits = [...new Set(about.sources.map(creditText))].join("; ");
  const whole = `${about.address} · ${dayMade(about)}`;
  const where = textWidth(whole, size) <= ROOM ? whole : `${new URL(about.address).hostname} · ${dayMade(about)}`;
  const rows = [...(credits ? wrap(`Data from ${credits}`, size, ROOM) : []), where];
  const elements = rows.map((text, i) =>
    element("text", { x: MARGIN, y: line * (i + 1), "font-size": size, fill: COLOURS.muted }, text));
  return { height: line * rows.length, elements };
}

const creditText = ({ provider, terms }: CatalogueEntry) => (terms ? `${provider} (${terms})` : provider);

/** Roughly how wide a character is in Arial, as a share of the size of the text, erring on the wide side. Only a
 *  browser could measure it. */
function characterWidth(character: string): number {
  if (/[mwMW%@…]/.test(character)) return 0.95;
  if (/[A-HJ-Z&]/.test(character)) return 0.74;
  return /[fijlrtI .,:;'"!|/\\()[\]·-]/.test(character) ? 0.33 : 0.57;
}

function textWidth(text: string, size: number): number {
  let width = 0;
  for (const character of text) width += characterWidth(character) * size;
  return width;
}

/** Cut short with an ellipsis if there isn't room for all of it. */
export function cutToFit(text: string, size: number, room: number): string {
  if (textWidth(text, size) <= room) return text;
  let width = textWidth("…", size);
  let end = 0;
  for (const character of text) {
    width += textWidth(character, size);
    if (width > room) break;
    end += character.length;
  }
  return `${text.slice(0, end)}…`;
}

function wrap(text: string, size: number, room: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const longer = line ? `${line} ${word}` : word;
    if (line && textWidth(longer, size) > room) {
      lines.push(line);
      line = word;
    } else line = longer;
  }
  return [...lines, line];
}

type Attributes = Record<string, string | number | undefined>;

/** Leaves out any attribute that is undefined. `inside` is either text or a list of elements already written. */
function element(name: string, attributes: Attributes, inside: string | string[] = []): string {
  const start = [name, ...Object.entries(attributes).flatMap(([key, value]) => {
    if (value === undefined) return [];
    return `${key}="${escaped(typeof value === "number" ? String(Math.round(value * 100) / 100) : value)}"`;
  })].join(" ");
  if (!inside.length) return `<${start}/>`;
  return `<${start}>${typeof inside === "string" ? escaped(inside) : `\n${inside.join("\n")}\n`}</${name}>`;
}

const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

function escaped(text: string): string {
  return text.replace(/[&<>"']/g, (character) => ENTITIES[character]!);
}
