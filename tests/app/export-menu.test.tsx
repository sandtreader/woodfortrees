import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ExportMenu } from "../../src/app/ExportMenu";

describe("the Export menu", () => {
  const about = () => { throw new Error("The graph's address is only worked out when it is needed"); };
  const html = renderToStaticMarkup(<ExportMenu datasets={[]} about={about} />);
  const entries = [...html.matchAll(/<button[^>]*>(.*?)<\/button>/g)].map(([, inside]) => inside!.replace(/<[^>]*>/g, ""));

  it("starts with copying the link, and then has what the graph can be saved as", () => {
    expect(entries).toEqual(["Export", "Copy link", "PNG picture", "SVG picture", "CSV data"]);
  });
});
