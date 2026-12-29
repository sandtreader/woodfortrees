import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";

// Safari on an iPad (17.7) sends no pointer events to a chart otherwise: what listens for them is React's root, an
// <astro-island>, which has no box, so Safari doesn't see that anything there wants them
it("asks for touches on every page, before anything is drawn, and without holding up scrolling", () => {
  const head = readFileSync("src/layouts/Page.astro", "utf8").match(/<head>.*<\/head>/s)![0];
  const scripts = [...head.matchAll(/<script is:inline>(.*?)<\/script>/gs)].map(([, script]) => script).join("\n");
  const document = { addEventListener: vi.fn() };
  new Function("document", scripts)(document);
  expect(document.addEventListener).toHaveBeenCalledWith("touchstart", expect.any(Function), { passive: true });
});
