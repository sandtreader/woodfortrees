import { describe, expect, it } from "vitest";
import { shareAt } from "../../src/app/Split";

describe("the divider", () => {
  it("goes where it is put, as a share of the height", () => {
    expect(shareAt(400, 1000)).toBe(0.4);
  });

  it("leaves room for both parts", () => {
    expect(shareAt(10, 1000)).toBe(0.16);
    expect(shareAt(990, 1000)).toBe(0.84);
  });

  it("goes in the middle if there isn't room", () => {
    expect(shareAt(10, 300)).toBe(0.5);
    expect(shareAt(10, 0)).toBe(0.5);
  });
});
