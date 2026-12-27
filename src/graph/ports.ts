import { modules, type PortDefinition } from "../engine";

/** One that we don't know may have both, so that its wires can be drawn. */
export function hasPort(type: string, direction: PortDefinition["direction"]): boolean {
  return modules.find((m) => m.type === type)?.ports.some((p) => p.direction === direction) ?? true;
}
