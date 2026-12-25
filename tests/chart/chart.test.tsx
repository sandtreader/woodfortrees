import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Chart } from "../../src/chart/Chart";
import { Legend } from "../../src/chart/Legend";
import { series } from "./helpers";

const count = (html: string, text: string) => html.split(text).length - 1;

describe("the chart", () => {
  const draw = (n: number) =>
    renderToStaticMarkup(<Chart datasets={Array.from({ length: n }, (_, i) => series([i, i + 1], undefined, { name: `S${i}` }))} width={800} height={400} />);

  it("draws a curve for each dataset, in a fixed order of colours", () => {
    const html = draw(3);
    expect(count(html, 'class="curve')).toBe(3);
    for (const n of [1, 2, 3]) expect(html).toContain(`var(--series-${n})`);
    expect(html).not.toContain("var(--series-4)");
  });

  it("tells the ninth from the first by its dashes", () => {
    const html = draw(9);
    expect(count(html, "stroke-dasharray")).toBe(1);
    expect(html).not.toContain("--series-9");
  });

  it("says what it is to a screen reader", () => {
    expect(draw(2)).toMatch(/role="img"[^>]*aria-label="[^"]*S0[^"]*S1/);
  });

  it("shows nothing if there is nothing to draw", () => {
    expect(draw(0)).not.toContain("<path");
  });
});

describe("the legend", () => {
  it("gives each dataset's name and steps", () => {
    const mean = { module: "mean", params: { samples: 12 } };
    const html = renderToStaticMarkup(<Legend datasets={[series([1], undefined, { name: "A", history: [mean] }), series([1], undefined, { name: "B" })]} />);
    expect(html).toContain("A · mean 12");
    expect(count(html, "<svg")).toBe(2); // a line of the right colour beside each
  });

  it("needs no colours for just one", () => {
    const html = renderToStaticMarkup(<Legend datasets={[series([1], undefined, { name: "<A>" })]} />);
    expect(html).toContain("&lt;A&gt;");
    expect(html).not.toContain("<svg");
  });
});
