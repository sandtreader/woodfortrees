import { describe, expect, it } from "vitest";
import type { ParamDefinition } from "../../src/engine";
import { readNumber, stepNumber } from "../../src/panels/number";

const number: ParamDefinition = { name: "amount", label: "Amount", type: "number", default: 0, step: 0.01, description: "" };
const count: ParamDefinition = { name: "samples", label: "Samples", type: "integer", default: 12, min: 1, description: "" };

describe("a number that is typed", () => {
  it("can be written in the usual ways", () => {
    expect(["12", " 0.5 ", ".5", "-3", "−0.42", "+2", "1e3", "1,200"].map((t) => readNumber(t, number))).toEqual([12, 0.5, 0.5, -3, -0.42, 2, 1000, 1200]);
  });

  it("is refused if the setting can't take it", () => {
    for (const text of ["", " ", "abc", "12 months", "Infinity", "0x10", "1,2"]) expect(readNumber(text, number), text).toBeUndefined();
    for (const text of ["0", "-5", "1.5"]) expect(readNumber(text, count), text).toBeUndefined();
    expect(readNumber("1", count)).toBe(1);
  });
});

describe("the arrow keys", () => {
  it("go up and down by the setting's own step", () => {
    expect(stepNumber(0.42, 1, number)).toBe(0.43);
    expect(stepNumber(0.42, -10, number)).toBe(0.32);
    expect(stepNumber(12, 1, count)).toBe(13);
  });

  it("go cleanly through zero, and keep finer figures", () => {
    let value = 0.03;
    for (let i = 0; i < 6; i++) value = stepNumber(value, -1, number);
    expect(value).toBe(-0.03);
    expect(stepNumber(-0.01, 1, number)).toBe(0);
    expect(stepNumber(0.425, 1, number)).toBe(0.435);
  });

  it("stop at the minimum", () => {
    expect(stepNumber(3, -10, count)).toBe(1);
    expect(stepNumber(1, -1, count)).toBe(1);
  });
});
