import { describe, expect, it, vi } from "vitest";
import { createData } from "../../src/app/data";
import { monthIndex, type Dataset } from "../../src/engine";
import type { Catalogue } from "../../src/model/catalogue";

const about = { group: "Test", description: "A test", provider: "Us", page: "http://us/", status: "live" as const };
const catalogue: Catalogue = {
  datasets: [
    { ...about, id: "a", name: "A", unit: "°C", url: "http://us/a.txt" },
    { ...about, id: "b", name: "B" },
    { ...about, id: "never", name: "Never", status: "unavailable" },
  ],
  unsupported: [],
};
const file = { id: "a", axis: { kind: "calendar", start: monthIndex(2000), step: 1 }, values: [1, null, 3] };

function setUp(load: (url: string) => Promise<unknown> = async () => file) {
  const fetched = vi.fn(load);
  const changed = vi.fn();
  return { data: createData(catalogue, fetched, changed), fetched, changed };
}

describe("a dataset's data", () => {
  it("is fetched when first asked for, and only then", async () => {
    const { data, fetched, changed } = setUp();
    expect(fetched).not.toHaveBeenCalled();
    expect(data.dataset("a")).toBe("loading");
    expect(data.dataset("a")).toBe("loading");
    await vi.waitFor(() => expect(changed).toHaveBeenCalledTimes(1));
    expect(fetched.mock.calls).toEqual([["/datasets/a.json"]]);
    expect(data.dataset("a")).toBe(data.dataset("a"));
  });

  it("becomes a Dataset, with NaN for gaps", async () => {
    const { data, changed } = setUp();
    data.dataset("a");
    await vi.waitFor(() => expect(changed).toHaveBeenCalled());
    expect(data.dataset("a")).toEqual({
      sourceId: "a", name: "A", valueUnit: "°C", sourceUrl: "http://us/a.txt", referenceUrl: "http://us/",
      axis: { kind: "calendar", start: monthIndex(2000), step: 1 }, values: Float64Array.of(1, NaN, 3), history: [],
    });
  });

  it("has no unit or source if the catalogue gives none", async () => {
    const { data, changed } = setUp();
    data.dataset("b");
    await vi.waitFor(() => expect(changed).toHaveBeenCalled());
    const b = data.dataset("b") as Dataset;
    expect("valueUnit" in b || "sourceUrl" in b).toBe(false);
  });

  it("is unavailable if it can't be loaded, and isn't asked for again", async () => {
    for (const load of [async () => Promise.reject(new Error("offline")), async () => ({ oops: true })]) {
      const { data, fetched, changed } = setUp(load);
      data.dataset("a");
      await vi.waitFor(() => expect(changed).toHaveBeenCalledTimes(1));
      expect(data.dataset("a")).toBe("unavailable");
      expect(fetched).toHaveBeenCalledTimes(1);
    }
  });

  it("is unavailable if the fetcher has never had it", () => {
    const { data, fetched } = setUp();
    expect(data.dataset("never")).toBe("unavailable");
    expect(fetched).not.toHaveBeenCalled();
  });

  it("is unknown if it isn't in the catalogue", () => {
    expect(setUp().data.dataset("nonsense")).toBe("unknown");
  });
});
