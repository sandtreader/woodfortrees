import { describe, expect, it } from "vitest";
import { isReadable, roomAround, roomToFit } from "../../src/graph/room";

const area = { left: 0, top: 0, right: 1200, bottom: 350 };
const palette = { left: 10, top: 10, right: 260, bottom: 300 };
const inspector = { left: 930, top: 10, right: 1190, bottom: 200 };
const across = (room: { left: number; right: number }) => [room.left, room.right];

describe("the room to leave round the nodes", () => {
  it("is clear of the panels", () => {
    expect(across(roomAround(area, [palette]))).toEqual([284, 24]);
    expect(across(roomAround(area, [palette, inspector]))).toEqual([284, 294]);
  });

  it("allows for the Inspector before it opens, if everything can still be read", () => {
    expect(across(roomToFit(area, [palette], { width: 540, height: 48 }))).toEqual([284, 294]);
    expect(across(roomToFit(area, [palette], { width: 800, height: 48 }))).toEqual([284, 294]);
  });

  it("doesn't if everything would be too small", () => {
    expect(across(roomToFit(area, [palette], { width: 1100, height: 48 }))).toEqual([284, 24]);
    expect(across(roomToFit({ ...area, right: 390 }, [], { width: 540, height: 48 }))).toEqual([24, 24]);
  });

  it("doesn't mind how small if it is the height that makes it so", () => {
    expect(across(roomToFit(area, [palette], { width: 540, height: 900 }))).toEqual([284, 294]);
  });
});

describe("whether everything can be shown and still read", () => {
  const room = { left: 284, top: 24, right: 294, bottom: 24 };

  it("is so if it needn't be made much smaller", () => {
    expect(isReadable(area, room, { width: 600, height: 200 })).toBe(true);
    expect(isReadable(area, room, { width: 880, height: 200 })).toBe(true);
  });

  it("isn't so if it is too wide or too high", () => {
    expect(isReadable(area, room, { width: 900, height: 200 })).toBe(false);
    expect(isReadable(area, room, { width: 600, height: 440 })).toBe(false);
  });
});
