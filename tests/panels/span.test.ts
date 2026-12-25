import { describe, expect, it } from "vitest";
import type { Axis, TimeAxis } from "../../src/engine";
import { spanText } from "../../src/panels/span";

const months = (step: number): TimeAxis => ({ kind: "calendar", start: 24000, step });
const every = (step: number): Axis => ({ kind: "fixed", start: 0, step });
const day = 86_400_000;

describe("how long so many samples last", () => {
  it("is in months or years for monthly and yearly data", () => {
    expect([1, 6, 12, 18, 120].map((n) => spanText([months(1)], n))).toEqual(["1 month", "6 months", "1 year", "18 months", "10 years"]);
    expect(spanText([months(12)], 5)).toBe("5 years");
  });

  it("is in the longest unit that fits exactly for anything shorter", () => {
    expect([1, 7, 14, 365].map((n) => spanText([every(day)], n))).toEqual(["1 day", "1 week", "2 weeks", "365 days"]);
    expect([1, 60, 90, 1440].map((n) => spanText([every(60_000)], n))).toEqual(["1 minute", "1 hour", "90 minutes", "1 day"]);
    expect([1, 250, 1000].map((n) => spanText([every(1)], n))).toEqual(["1 ms", "250 ms", "1 second"]);
  });

  it("is only given if it is the same for every dataset", () => {
    expect(spanText([months(1), { kind: "calendar", start: 5, step: 1 }], 12)).toBe("1 year");
    expect(spanText([months(1), months(12)], 12)).toBeUndefined();
    expect(spanText([months(1), every(day)], 12)).toBeUndefined();
    expect(spanText([], 12)).toBeUndefined();
  });

  it("isn't given for uneven samples or harmonics", () => {
    expect(spanText([{ kind: "explicit", times: Float64Array.of(1, 5) }], 12)).toBeUndefined();
    expect(spanText([{ kind: "frequency", start: 0, step: 1, total: 100, time: months(1) }], 12)).toBeUndefined();
  });
});
