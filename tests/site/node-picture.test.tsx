import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NODE } from "../../src/model/layout";
import { NodePicture } from "../../src/site/NodePicture";
import { catalogue } from "../../src/site/sources";
import { readXml } from "../chart/helpers";

const draw = (path: string) => readXml(renderToStaticMarkup(<NodePicture path={path} catalogue={catalogue} />));

describe("a picture of a node graph", () => {
  it("has a box for each node, with what the node says", () => {
    const elements = draw("gistemp,rss/from:1979/mean:12");
    expect(elements.filter((e) => e.name === "rect")).toHaveLength(5);
    const texts = elements.filter((e) => e.name === "text").map((e) => e.text);
    expect(texts).toEqual(["GISTEMP", "Dataset", "RSS", "Dataset", "From", "1979", "Mean", "12", "Graph"]);
  });

  it("has a wire for each connection, from the right of one box to the left of another", () => {
    const elements = draw("gistemp,rss/mean:12");
    const wires = elements.filter((e) => e.name === "path").map((e) => e.attributes.d!);
    expect(wires).toHaveLength(3);
    const boxes = elements.filter((e) => e.name === "rect").map(({ attributes: { x, y } }) => ({ x: Number(x), y: Number(y) }));
    for (const wire of wires) {
      const numbers = wire.match(/-?[\d.]+/g)!.map(Number);
      const [fromX, fromY, toX, toY] = [numbers[0]!, numbers[1]!, numbers.at(-2)!, numbers.at(-1)!];
      expect(boxes.some((b) => b.x + NODE.width === fromX && b.y + NODE.height / 2 === fromY)).toBe(true);
      expect(boxes.some((b) => b.x === toX && b.y + NODE.height / 2 === toY)).toBe(true);
    }
  });

  it("fits inside itself", () => {
    const [svg, ...others] = draw("gistemp/mean:12/plot/rss/trend/plot/uah");
    const [left, top, width, height] = svg!.attributes.viewBox!.split(" ").map(Number) as [number, number, number, number];
    for (const { name, attributes: { x, y } } of others) {
      if (name !== "rect") continue;
      expect(Number(x)).toBeGreaterThan(left);
      expect(Number(y)).toBeGreaterThan(top);
      expect(Number(x) + NODE.width).toBeLessThan(left + width);
      expect(Number(y) + NODE.height).toBeLessThan(top + height);
    }
  });

  it("says in words what it shows", () => {
    const [svg] = draw("gistemp,rss/mean:12");
    expect(svg!.attributes.role).toBe("img");
    expect(svg!.attributes["aria-label"]).toBe("Node graph: GISTEMP into Mean, RSS into Mean, Mean into Graph");
  });
});
