import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { writeCsv } from "../../src/chart/csv";
import { fileName } from "../../src/chart/export";
import { layoutChart } from "../../src/chart/layout";
import { COLOURS, writeSvg } from "../../src/chart/svg";
import { monthIndex, type Axis, type Dataset } from "../../src/engine";
import { about, readXml, series } from "./helpers";

const mean = [{ module: "mean", params: { samples: 12 } }];
const harmonics = (start: number): Axis => ({ kind: "frequency", start, step: 1, total: 8, time: { kind: "calendar", start: 0, step: 1 } });
const named = (name: string, extra: Partial<Dataset> = {}) => series([1, 2, 4], undefined, { name, ...extra });

describe("a CSV file", () => {
  /** All but the lines about it. */
  const rows = (...datasets: Dataset[]) => writeCsv(datasets, about).split("\n").filter((line) => !/^\uFEFF?#/.test(line));
  const times = (dataset: Dataset) => rows(dataset).slice(1, -1).map((line) => line.split(",")[0]);

  it("says what it is, then has a row for each time and a column for each curve", () => {
    const a = named("GISTEMP", { history: mean });
    const b = series([0.1 + 0.2, NaN], { kind: "calendar", start: monthIndex(1999, 12), step: 2 }, { name: "RSS", valueUnit: undefined });
    // Excel takes it for something other than UTF-8 without the mark at the start
    expect(writeCsv([a, b], about)).toBe(`\uFEFF# Wood for Trees, 2026-12-25
# https://www.woodfortrees.org/plot/gistemp/mean:12/plot/rss
# GISTEMP: NASA & friends, https://nasa.example/gistemp
# Please cite: Lenssen, N. (2024), "GISTEMP"
# GISTEMP land: NASA & friends, https://nasa.example/land
# RSS: Remote Sensing Systems, https://rss.example/
# Terms: Free for research, https://rss.example/terms
# CO2: NOAA, https://noaa.example/
# Terms: Freely available
Time,GISTEMP · mean 12 (°C),RSS
1999-12,,0.3
2000-01,1,
2000-02,2,
2000-03,4,
`);
  });

  it("has quotes where they are needed", () => {
    expect(rows(named('Average of "A", B'))[0]).toBe('Time,"Average of ""A"", B (°C)"');
  });

  it("has times in the same form, as fine as they need", () => {
    const at = (kind: "fixed", start: string, step: number) => named("X", { axis: { kind, start: Date.parse(start), step } });
    expect(times(named("X", { axis: { kind: "calendar", start: monthIndex(850), step: 12 } }))).toEqual(["0850", "0851", "0852"]);
    expect(times(at("fixed", "2026-12-31", 86_400_000))).toEqual(["2026-12-31", "2027-01-01", "2027-01-02"]);
    expect(times(at("fixed", "2026-12-31T23:59Z", 60_000))).toEqual(["2026-12-31T23:59Z", "2027-01-01T00:00Z", "2027-01-01T00:01Z"]);
    expect(times(at("fixed", "2026-12-31T23:59:59Z", 1000))[0]).toBe("2026-12-31T23:59:59Z");
    expect(times(at("fixed", "2026-12-31T23:59:59.500Z", 250))[0]).toBe("2026-12-31T23:59:59.500Z");
    const mixed = rows(named("X"), at("fixed", "2000-01-15", 86_400_000)).slice(1, 4);
    expect(mixed).toEqual(["2000-01-01,1,", "2000-01-15,,1", "2000-01-16,,2"]);
  });

  it("has harmonics after a Fourier", () => {
    expect(rows(named("X", { axis: harmonics(2) }))).toEqual(["Harmonic,X (°C)", "2,1", "3,2", "4,4", ""]);
  });

  it("has 12 figures, and nothing for people only, such as commas", () => {
    const values = [1 / 3, -1234567.5, 1e-9, 6.02e23, -0];
    expect(rows(series(values)).slice(1, -1).map((line) => line.split(",")[1])).toEqual(["0.333333333333", "-1234567.5", "1e-9", "6.02e+23", "0"]);
  });
});

describe("a picture", () => {
  const draw = (...datasets: Dataset[]) => readXml(writeSvg(datasets, about));
  const texts = (...datasets: Dataset[]) => draw(...datasets).filter((e) => e.name === "text").map((e) => e.text);
  const curves = (...datasets: Dataset[]) => draw(...datasets).filter((e) => e.name === "path");

  it("has the light colours of the site", () => {
    const css = readFileSync("src/styles/site.css", "utf8");
    const colour = (name: string) => new RegExp(`--${name}: (#\\w+);`).exec(css)![1]; // the first is the light one
    const { series, ...others } = COLOURS;
    for (const [name, value] of Object.entries(others)) expect(value, name).toBe(colour(name));
    expect(series).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map((n) => colour(`series-${n}`)));
  });

  it("stands alone, at its own size", () => {
    const svg = writeSvg([named("A"), named("B")], about);
    const [root, background] = readXml(svg);
    const { width, height, viewBox, xmlns } = root!.attributes;
    expect([root!.name, xmlns, width, viewBox]).toEqual(["svg", "http://www.w3.org/2000/svg", "1200", `0 0 1200 ${height}`]);
    expect(background).toMatchObject({ name: "rect", attributes: { width: "1200", height, fill: COLOURS.surface } });
    // Many programs that open SVG know nothing of these
    expect(svg).not.toMatch(/var\(|class=|style=|<style|undefined|NaN|foreignObject/);
  });

  it("has the chart just as it is on a page of that size", () => {
    const datasets = [named("A"), series([5, 3, NaN, 2])];
    const { curves: paths, xTicks, yTicks } = layoutChart(datasets, 1200, 600)!;
    expect(curves(...datasets).map((c) => c.attributes.d)).toEqual(paths);
    expect(texts(...datasets)).toEqual(expect.arrayContaining([...xTicks, ...yTicks].map((t) => t.label)));
    expect(texts(...datasets)).toContain("°C");
    expect(texts(named("A", { axis: harmonics(0) }))).toContain("Harmonic");
  });

  it("has each curve in its own colour, with dashes from the ninth", () => {
    const found = curves(...Array.from({ length: 10 }, (_, n) => named(`N${n}`))).map((c) => c.attributes);
    expect(found.map((a) => a.stroke)).toEqual([...COLOURS.series, ...COLOURS.series.slice(0, 2)]);
    expect(found.map((a) => a["stroke-dasharray"])).toEqual([...new Array(8).fill(undefined), "6 5", "6 5"]);
    expect(found.every((a) => a.fill === "none" && a["stroke-width"] === "2")).toBe(true);
  });

  it("has a legend, with keys if there is more than one curve", () => {
    const one = draw(named("GISTEMP", { history: mean }));
    expect(one.filter((e) => e.text === "GISTEMP · mean 12" && e.name === "text")).toHaveLength(1);
    const keys = (elements: ReturnType<typeof draw>) => elements.filter((e) => e.name === "line" && COLOURS.series.includes(e.attributes.stroke!));
    expect(keys(one)).toHaveLength(0);
    expect(keys(draw(named("A"), named("B"))).map((k) => k.attributes.stroke)).toEqual(COLOURS.series.slice(0, 2));
  });

  it("grows to fit a long legend, and leaves the chart as it was", () => {
    const many = Array.from({ length: 12 }, (_, n) => named(`A dataset with a long name, number ${n}`, { history: mean }));
    const height = (elements: ReturnType<typeof draw>) => Number(elements[0]!.attributes.height);
    const drawn = draw(...many);
    expect(height(drawn)).toBeGreaterThan(height(draw(named("A"))) + 40);
    const legend = drawn.filter((e) => e.name === "text" && e.text.startsWith("A dataset"));
    expect(legend).toHaveLength(12);
    const places = legend.map((e) => `${e.attributes.x},${e.attributes.y}`);
    expect(new Set(places).size).toBe(12);
    expect(new Set(legend.map((e) => e.attributes.y)).size).toBeGreaterThan(2);
  });

  it("cuts short a name that is wider than the picture", () => {
    const [name] = texts(named(`Average of ${"something, ".repeat(100)}`)).filter((t) => t.startsWith("Average of"));
    expect(name).toMatch(/^Average of something, .*…$/);
    expect(name!.length).toBeLessThan(200);
  });

  it("says who the data is from, each once, with their terms, and where the graph is", () => {
    const all = texts(named("A")).join(" ");
    expect(all).toContain("Data from NASA & friends; Remote Sensing Systems (Free for research); NOAA (Freely available)");
    expect(all).toContain("https://www.woodfortrees.org/plot/gistemp/mean:12/plot/rss");
    expect(all).toContain("2026-12-25");
  });

  it("wraps long credits, and has only the site's name if the address is too long", () => {
    const sources = Array.from({ length: 9 }, (_, n) => ({ ...about.sources[0]!, provider: `A provider with quite a long name, number ${n}` }));
    const address = `https://www.woodfortrees.org/plot/${"gistemp/plot/".repeat(40)}rss`;
    const elements = readXml(writeSvg([named("A")], { ...about, sources, address }));
    const lines = elements.filter((e) => e.name === "text").map((e) => e.text);
    expect(lines.filter((t) => t.includes("A provider")).length).toBeGreaterThan(1);
    for (const n of [0, 8]) expect(lines.join(" ")).toContain(`number ${n}`);
    expect(Math.max(...lines.map((t) => t.length))).toBeLessThan(230);
    expect(lines.join(" ")).toContain("www.woodfortrees.org");
    // It is still in the file, for whoever looks
    expect(elements.find((e) => e.name === "desc")!.text).toContain(address);
  });

  it("copes with names that mean something in XML, and with nothing to draw", () => {
    expect(texts(named(`<b> & "c" 'd'`))).toContain(`<b> & "c" 'd'`);
    expect(curves(series([NaN, NaN]))).toEqual([]);
    expect(() => draw()).not.toThrow();
  });

  it("keeps everything inside it", () => {
    const elements = draw(...Array.from({ length: 20 }, (_, n) => named(`Curve ${n}`)));
    const height = Number(elements[0]!.attributes.height);
    for (const { name, attributes } of elements) {
      if (name !== "text") continue;
      expect(Number(attributes.x)).toBeGreaterThanOrEqual(0);
      expect(Number(attributes.x)).toBeLessThanOrEqual(1200);
      expect(Number(attributes.y)).toBeLessThanOrEqual(height);
    }
  });
});

describe("the name of a file", () => {
  it("is the site and the datasets, each once", () => {
    expect(fileName([named("GISTEMP"), named("UAH 6.1"), named("GISTEMP", { history: mean })], "png")).toBe("woodfortrees-gistemp-uah-6.1.png");
    expect(fileName([named("Average of A, B/C")], "csv")).toBe("woodfortrees-average-of-a-b-c.csv");
  });

  it("isn't too long, and ends on a whole word", () => {
    const name = fileName([named("Something ".repeat(30))], "svg");
    expect(name).toMatch(/^woodfortrees(-something)+\.svg$/);
    expect(name.length).toBeLessThan(90);
  });
});
