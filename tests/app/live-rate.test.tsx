import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LiveRate } from "../../src/app/LiveRate";
import { perCentury } from "../../src/app/summary";
import { createEngine, monthIndex, type Dataset } from "../../src/engine";
import { readAddress } from "../../src/model/read-address";
import { catalogue } from "../../src/site/sources";

/** What a graph draws if its data rises steadily by so much a month, from 1979. */
function draw(path: string, rise: number, valueUnit?: string): Dataset[] {
  const { graph } = readAddress(path, catalogue);
  const dataset = (id: string): Dataset => ({
    sourceId: id, name: id, ...(valueUnit && { valueUnit }), axis: { kind: "calendar", start: monthIndex(1979), step: 1 },
    values: Float64Array.from({ length: 560 }, (_, i) => i * rise), history: [],
  });
  const end = graph.nodes.find((n) => n.type === "graph")!.id;
  return createEngine({ dataset }).evaluate(graph, [end]).get(end)!.outputs;
}

describe("a rate per century", () => {
  it("comes from the trend, whatever else is drawn", () => {
    expect(perCentury(draw("wti2/last:360/trend", 0.002, "°C"))).toBe("2.4°C/century");
    expect(perCentury(draw("wti2/last:360/plot/wti2/last:360/trend", 0.002, "°C"))).toBe("2.4°C/century");
  });

  it("is right for a trend too short to be given per decade", () => {
    expect(perCentury(draw("wti2/last:60/trend", 0.002, "°C"))).toBe("2.4°C/century");
  });

  it("keeps its last figure even if that is 0, and has a real minus sign", () => {
    expect(perCentury(draw("wti2/last:360/trend", 0.0025, "°C"))).toBe("3.0°C/century");
    expect(perCentury(draw("wti2/last:360/trend", -0.001, "°C"))).toBe("−1.2°C/century");
  });

  it("is not made up if there is no trend", () => {
    expect(perCentury([])).toBeUndefined();
    expect(perCentury(draw("wti2/last:360", 0.002, "°C"))).toBeUndefined();
  });
});

describe("a rate among the text", () => {
  it("is a link to its graph, and makes sense until it has loaded, or if it never does", () => {
    expect(renderToStaticMarkup(<LiveRate path="wti2/last:360/trend" />)).toBe('<a href="/plot/wti2/last:360/trend">at this rate</a>');
  });

  it("is on the home page, for WTI2 over the last 30 years", () => {
    const home = readFileSync("src/pages/index.astro", "utf8");
    expect(home).toMatch(/currently <LiveRate path="wti2\/last:360\/plot\/wti2\/last:360\/trend" client:\w+ \/>\)/);
    expect(home).not.toContain("XXX");
  });
});
