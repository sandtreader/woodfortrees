import { existsSync, readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Logo } from "../../src/site/Logo";

const layout = readFileSync("src/layouts/Page.astro", "utf8");

describe("the site's icons", () => {
  it("are on every page, and are there", () => {
    const icons = [...layout.matchAll(/<link rel="(?:icon|apple-touch-icon)" href="([^"]+)"/g)].map((m) => m[1]!);
    expect(icons).toEqual(["/favicon.ico", "/favicon.svg", "/apple-touch-icon.png"]);
    for (const icon of icons) expect(existsSync(`public${icon}`), icon).toBe(true);
  });

  it("have the sizes that browsers and phones ask for", () => {
    const ico = readFileSync("public/favicon.ico");
    const count = ico.readUInt16LE(4);
    expect(Array.from({ length: count }, (_, i) => ico[6 + 16 * i])).toEqual([16, 32, 48]);
    const png = readFileSync("public/apple-touch-icon.png");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([180, 180]);
  });
});

describe("the logo", () => {
  it("is before the home page's title, and in the app's link to it", () => {
    expect(readFileSync("src/pages/index.astro", "utf8")).toMatch(/<h1[^>]*><Logo \/>\s*Seeing the Wood for Trees<\/h1>/);
    expect(readFileSync("src/app/PlotApp.tsx", "utf8")).toMatch(/<a className="home" href="\/"><Logo \/>\s*Wood for Trees<\/a>/);
  });

  it("is passed over by screen readers, as the name is beside it", () => {
    expect(renderToStaticMarkup(<Logo />)).toMatch(/^<svg[^>]*aria-hidden="true"/);
  });
});
