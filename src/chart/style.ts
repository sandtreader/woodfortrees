const COLOURS = 8;
/** For each set of eight curves. The first is solid. */
const DASHES = [undefined, "6 5", "1 5"];

/** Undefined if the nth curve is solid. */
export function seriesDashes(n: number): string | undefined {
  return DASHES[Math.floor(n / COLOURS) % DASHES.length];
}

export function seriesColour(n: number): string {
  return `var(--series-${(n % COLOURS) + 1})`;
}

/** The look of the nth curve, counting from 0. */
export function curveStyle(n: number): { stroke: string; strokeDasharray?: string } {
  const dashes = seriesDashes(n);
  return { stroke: seriesColour(n), ...(dashes && { strokeDasharray: dashes }) };
}
