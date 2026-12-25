// Numbers as typed into the Inspector.

import type { ParamDefinition } from "../engine";

/** Digits, perhaps with commas between the thousands, a decimal point and a power of ten. */
const NUMBER = /^[+-]?(?=\.?\d)(\d{1,3}(,\d{3})+|\d*)(\.\d*)?(e[+-]?\d+)?$/i;

/** What was typed, or undefined if the param can't take it. */
export function readNumber(text: string, param: ParamDefinition): number | undefined {
  const typed = text.trim().replaceAll("−", "-");
  if (!NUMBER.test(typed)) return undefined;
  const value = Number(typed.replaceAll(",", ""));
  if (!Number.isFinite(value) || value < (param.min ?? -Infinity)) return undefined;
  if (param.type === "integer" && !Number.isInteger(value)) return undefined;
  // Never −0
  return value + 0;
}

/** So many steps up or down, but not past the minimum. */
export function stepNumber(value: number, steps: number, param: ParamDefinition): number {
  const step = param.step ?? 1;
  // Adding 0.01 gathers errors in the 17th figure, so round to the decimals there should be
  const decimals = Math.min(100, Math.max(decimalsIn(value), decimalsIn(step)));
  const stepped = Number((value + steps * step).toFixed(decimals)) + 0;
  return Math.max(stepped, param.min ?? -Infinity);
}

function decimalsIn(value: number): number {
  const [digits, power] = String(value).split("e");
  return Math.max(0, (digits!.split(".")[1]?.length ?? 0) - Number(power ?? 0));
}
