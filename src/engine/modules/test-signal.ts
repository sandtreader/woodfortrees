import { monthIndex } from "../axis";
import type { ModuleDefinition } from "../types";
import { source } from "./helpers";

const length = 1200;

/** Height of a wave after some number of cycles, the same as the old site's. */
function wave(shape: string, cycles: number): number {
  const part = cycles % 1;
  switch (shape) {
    case "square": return part < 0.5 ? -0.5 : 0.5;
    case "sawtooth": return part - 0.5;
    case "triangle": return part < 0.5 ? 2 * part - 0.5 : 1.5 - 2 * part;
    default: return Math.sin(2 * Math.PI * part) / 2;
  }
}

/** Always the same, so that a shared graph looks the same to everyone. Park and Miller's "minimal standard" generator. */
function noise(): Float64Array {
  const modulus = 2 ** 31 - 1;
  let state = 19790101;
  return Float64Array.from({ length }, () => {
    state = (state * 48271) % modulus;
    return state / modulus - 0.5;
  });
}

export const testSignalModule: ModuleDefinition = {
  type: "test-signal",
  name: "Test signal",
  group: "Source",
  description: "A made-up signal, for trying things out: 1200 months from 1900, between −0.5 and 0.5.",
  ports: source,
  params: [
    { name: "shape", label: "Shape", type: "enum", default: "sine", options: ["sine", "square", "sawtooth", "triangle", "noise"], description: "Shape of the wave." },
    { name: "cycles", label: "Cycles", type: "number", default: 1, min: 1, description: "Complete waves over the whole length. Not used for noise." },
  ],
  label: () => "",
  run(_, params) {
    const shape = String(params.shape);
    const cycles = Number(params.cycles);
    const values = shape === "noise" ? noise() : Float64Array.from({ length }, (_, i) => wave(shape, (i * cycles) / length));
    const title = shape[0]!.toUpperCase() + shape.slice(1);
    const name = shape === "noise" || cycles === 1 ? title : `${title}, ${cycles} cycles`;
    const axis = { kind: "calendar" as const, start: monthIndex(1900), step: 1 };
    return { outputs: [{ sourceId: "test-signal", name, axis, values, history: [] }], issues: [] };
  },
};
