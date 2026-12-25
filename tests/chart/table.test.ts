import { describe, expect, it } from "vitest";
import { tableRows } from "../../src/chart/table";
import { valueText } from "../../src/chart/text";
import { monthIndex } from "../../src/engine";
import { series } from "./helpers";

describe("the table", () => {
  it("has a row for every time in any dataset, in order", () => {
    const a = series([1, NaN, 3]);
    const b = series([10, 20], { kind: "calendar", start: monthIndex(1999, 12), step: 2 });
    expect(tableRows([a, b])).toEqual([
      { label: "Dec 1999", values: [undefined, 10] },
      { label: "Jan 2000", values: [1, undefined] },
      { label: "Feb 2000", values: [undefined, 20] },
      { label: "Mar 2000", values: [3, undefined] },
    ]);
  });

  it("is empty for no datasets", () => {
    expect(tableRows([])).toEqual([]);
  });
});

describe("a value as text", () => {
  it("has five figures at most, and no more than it needs", () => {
    expect([0.638, 429.18, 1361.571, 67, 0, -0.123456, 1 / 3].map(valueText)).toEqual([
      "0.638", "429.18", "1361.6", "67", "0", "−0.12346", "0.33333",
    ]);
  });

  it("copes with the very large and small", () => {
    expect([1_234_567, -0.00000123].map(valueText)).toEqual(["1,234,567", "−1.23e−6"]);
  });
});
