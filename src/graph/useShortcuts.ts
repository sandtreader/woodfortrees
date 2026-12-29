import { useEffect, useEffectEvent } from "react";

type Action = "remove" | "undo" | "redo" | "duplicate" | "selectAll" | "selectNone";

/** Keys that work wherever the focus is, but for text fields, which need them. Those for actions that aren't given are
 *  left to the browser. */
export function useShortcuts(actions: Partial<Record<Action, () => void>>): void {
  const press = useEffectEvent((e: KeyboardEvent) => {
    const action = actionFor(e);
    const act = action && actions[action];
    if (!act) return;
    // The browser would add a bookmark, say
    e.preventDefault();
    if (!e.repeat || action === "undo" || action === "redo") act();
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => press(e);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
}

function actionFor(e: KeyboardEvent): Action | undefined {
  const at = e.target instanceof HTMLElement ? e.target : undefined;
  if (e.altKey || at?.isContentEditable || at?.matches("input, textarea")) return undefined;
  const key = e.key.toLowerCase();
  if (e.ctrlKey || e.metaKey) {
    if (key === "z") return e.shiftKey ? "redo" : "undo";
    if (e.shiftKey) return undefined;
    return key === "y" ? "redo" : key === "d" ? "duplicate" : key === "a" ? "selectAll" : undefined;
  }
  // A list takes plain keys itself
  if (at?.matches("select")) return undefined;
  return key === "delete" || key === "backspace" ? "remove" : key === "escape" ? "selectNone" : undefined;
}
