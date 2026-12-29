// What the site needs of its web server, tried on a real one: SITE=https://staging.woodfortrees.org pnpm test:server

import { describe, expect, it } from "vitest";

const site = process.env.SITE?.replace(/\/$/, "") ?? "";
const get = (path: string, headers: Record<string, string> = {}) => fetch(site + path, { redirect: "manual", headers });
/** Where a redirect goes, without this site's own name. */
const target = (response: Response) => response.headers.get("location")?.replace(site, "");
/** Addresses that have to come out of a redirect to another host just as they went in. */
const exact = [
  "/", "/notes", "/graph/wti", "/plot/gistemp,rss/from:1979/mean:12", "/plot/uah%2Fmean:12", "/plot/wti%20/%23%25", "/?a=b%2Fc&d",
  `/plot/${"gistemp,".repeat(60)}rss/mean:12`,
];

describe.skipIf(!site)(`the server at ${site || "SITE"}`, () => {
  it.each(["/", "/tutorial/", "/notes/", "/references/", "/plot/"])("has %s, checked for changes at every visit", async (path) => {
    const page = await get(path);
    expect(page.status).toBe(200);
    expect(page.headers.get("content-type")).toMatch("text/html");
    expect(page.headers.get("cache-control")).toBe("no-cache");
  });

  it("gives every address under /plot/ to the app", async () => {
    const app = await (await get("/plot/")).text();
    const long = `/plot/${"gistemp,".repeat(60)}rss/mean:12`; // more than a file's name may have
    for (const path of ["/plot/wti2", "/plot/gistemp,rss/from:1979/mean:12/plot/wti/trend", "/plot/uah%2Fmean:12", "/plot/x.php", long]) {
      const page = await get(path);
      expect(page.status, path).toBe(200);
      expect(await page.text(), path).toBe(app);
    }
  });

  it.each([
    ["/plot", "/plot/"],
    ["/help", "/tutorial/"],
    ["/help/", "/tutorial/"],
    ["/examples", "/tutorial/"],
    ["/credits", "/references/"],
    ["/software", "/references/#software"],
  ])("sends %s to %s", async (from, to) => {
    const response = await get(from);
    expect(response.status).toBe(301);
    expect(target(response)).toBe(to);
  });

  // Browsers remember that the old site sent /notes/ to /notes, so sending them back again would never end
  it("has the notes at /notes as well, without a redirect", async () => {
    const [notes, slash] = await Promise.all([get("/notes"), get("/notes/")]);
    expect([notes.status, slash.status]).toEqual([200, 200]);
    expect(await notes.text()).toBe(await slash.text());
  });

  it("has one small picture for every old one, as other sites still show them", async () => {
    const long = `/graph/${"wti/mean:12/plot/".repeat(30)}wti`;
    for (const path of ["/graph", "/graph/wti", "/graph/wti/from:1979/mean:12/plot/wti/trend", "/graph/uah%2Fmean:12", long]) {
      const picture = await get(path);
      // Not 410 Gone, as some forums fetch pictures for their readers, and only pass on those that are 200
      expect([picture.status, picture.headers.get("content-type")], path).toEqual([200, "image/png"]);
      const png = Buffer.from(await picture.arrayBuffer());
      expect([png.readUInt32BE(16), png.readUInt32BE(20)], path).toEqual([320, 240]);
      expect(png.length, path).toBeLessThan(10_000);
    }
    expect((await get("/graphs")).status).toBe(404);
  });

  it("says that the old data, sound and software have gone for good", async () => {
    for (const path of ["/data/wti/from:1979", "/audio/wti", "/data", "/downloads/analyse-0.9.6.tgz"]) {
      expect((await get(path)).status, path).toBe(410);
    }
  });

  it("has no page below a note, and shows nobody its directories", async () => {
    for (const path of ["/notes/plot/wti", "/nothing"]) expect((await get(path)).status, path).toBe(404);
    for (const path of ["/_astro/", "/datasets/"]) expect((await get(path)).status, path).toBe(403);
  });

  it("sends the data compressed, and only when it has changed", async () => {
    const data = await get("/datasets/catalogue.json");
    expect(data.status).toBe(200);
    expect(data.headers.get("content-type")).toMatch("application/json");
    expect(data.headers.get("content-encoding")).toBe("gzip");
    expect(data.headers.get("cache-control")).toBe("no-cache");
    expect((await data.json()).datasets.length).toBeGreaterThan(50);

    const etag = data.headers.get("etag");
    const again = { "if-modified-since": data.headers.get("last-modified")!, ...(etag && { "if-none-match": etag }) };
    expect((await get("/datasets/catalogue.json", again)).status).toBe(304);
  });

  it("has data from the last two nights", async () => {
    const { datasets } = await (await get("/datasets/catalogue.json")).json();
    const newest = Math.max(...datasets.map((d: { fetched?: string }) => Date.parse(d.fetched ?? "")).filter(Number.isFinite));
    expect(Date.now() - newest).toBeLessThan(2 * 86_400_000);
  });

  it.each(["/favicon.ico", "/favicon.svg", "/apple-touch-icon.png"])("has %s", async (path) => {
    const icon = await get(path);
    expect([icon.status, icon.headers.get("content-type")?.split("/")[0]]).toEqual([200, "image"]);
  });

  it("lets browsers keep the files whose names change with what is in them", async () => {
    const file = (await (await get("/plot/")).text()).match(/\/_astro\/[\w.-]+\.js/)![0];
    expect((await get(file)).headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
  });

  it("keeps crawlers out of the graphs, as there is no end to them", async () => {
    expect(await (await get("/robots.txt")).text()).toMatch(/^Disallow: \/plot\/$/m);
  });

  it.runIf(site.startsWith("https:"))("moves everyone to https, at the same address", async () => {
    for (const path of exact) {
      const response = await fetch(site.replace("https:", "http:") + path, { redirect: "manual" });
      expect(response.status, path).toBe(301);
      expect(target(response), path).toBe(path);
    }
  });

  it.runIf(site === "https://woodfortrees.org")("sends www to the same address without it, in one step", async () => {
    for (const www of ["https://www.woodfortrees.org", "http://www.woodfortrees.org"]) {
      for (const path of exact) {
        const response = await fetch(www + path, { redirect: "manual" });
        expect(response.status, www + path).toBe(301);
        expect(response.headers.get("location"), www + path).toBe(site + path);
      }
    }
  });

  it.runIf(site.includes("//staging."))("stays out of search engines while it is only for testing", async () => {
    expect((await get("/")).headers.get("x-robots-tag")).toBe("noindex");
  });

  it.skipIf(site.includes("//staging."))("lets search engines in when it is live", async () => {
    expect((await get("/")).headers.get("x-robots-tag")).toBeNull();
  });
});
