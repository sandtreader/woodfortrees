import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isElsewhere } from "../../src/site/new-tabs";

describe("a link that opens a new tab", () => {
  const here = "https://www.woodfortrees.org/notes/#wti";

  it("goes to another site", () => {
    expect(isElsewhere("https://berkeleyearth.org/", here)).toBe(true);
    expect(isElsewhere("http://sandtreader.com", here)).toBe(true);
  });

  it("isn't one to this site, however it is written", () => {
    for (const href of ["/plot/wti2", "#best", "../tutorial/", "https://www.woodfortrees.org/notes/#wti"]) {
      expect(isElsewhere(href, here), href).toBe(false);
    }
  });

  it("isn't one that no browser tab can show", () => {
    expect(isElsewhere("mailto:someone@example.com", here)).toBe(false);
    expect(isElsewhere("blob:https://www.woodfortrees.org/1234", here)).toBe(false);
  });

  it("can be on any page, as they all share a layout", () => {
    expect(readFileSync("src/layouts/Page.astro", "utf8")).toMatch(/<script>[^<]*openNewTabs\(\)/);
  });
});
