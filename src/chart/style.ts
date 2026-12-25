const COLOURS = 8;
/** For each set of eight curves. The first is solid. */
const DASHES = [undefined, "6 5", "1 5"];

export function seriesColour(n: number): string {
  return `var(--series-${(n % COLOURS) + 1})`;
}

/** The look of the nth curve, counting from 0. */
export function curveStyle(n: number): { stroke: string; strokeDasharray?: string } {
  const dashes = DASHES[Math.floor(n / COLOURS) % DASHES.length];
  return { stroke: seriesColour(n), ...(dashes && { strokeDasharray: dashes }) };
}
