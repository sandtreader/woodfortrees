import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LiveGraph } from "../../src/app/LiveGraph";
import { createLoader } from "../../src/app/load";

describe("a graph in a page", () => {
  const html = renderToStaticMarkup(<LiveGraph path="gistemp,rss/mean:12" caption="Two of them" />);

  it("is a link to the app until it has loaded, or if it never does", () => {
    expect(html).toContain('href="/plot/gistemp,rss/mean:12"');
    expect(html).toContain("Two of them");
    expect(html).toContain("Loading");
  });
});

describe("loading for a page of graphs", () => {
  it("asks for each file once, however many want it", async () => {
    const get = vi.fn(async (url: string) => ({ url }));
    const load = createLoader(get);
    const [a, b] = await Promise.all([load("/x"), load("/x")]);
    expect(a).toBe(b);
    expect(await load("/x")).toBe(a);
    await load("/y");
    expect(get.mock.calls).toEqual([["/x"], ["/y"]]);
  });

  it("asks again after a failure", async () => {
    const get = vi.fn(async () => "found").mockRejectedValueOnce(new Error("offline"));
    const load = createLoader(get);
    await expect(load("/x")).rejects.toThrow("offline");
    expect(await load("/x")).toBe("found");
  });
});
