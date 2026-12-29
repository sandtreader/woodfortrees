import { indexAt, type Dataset } from "../engine";

/** Whether a time makes sense for any of the inputs, or for monthly data if there are none. It can be blank. */
export function isTime(text: string, inputs: Dataset[]): boolean {
  if (!text) return true;
  if (!inputs.length) return indexAt({ kind: "calendar", start: 0, step: 1 }, 1, text) !== undefined;
  return inputs.some(({ axis, values }) => indexAt(axis, values.length, text) !== undefined);
}
