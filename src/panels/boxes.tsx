// Boxes to type a number or a time in. What is typed takes effect on Enter or on leaving the box. Escape puts back the old
// value, and so does typing something that can't be used.

import { useReducer, useRef, type InputHTMLAttributes, type KeyboardEvent } from "react";
import type { ParamDefinition } from "../engine";
import { plain } from "../engine/modules/helpers";
import type { DocumentStore } from "../model/store";
import { useGesture } from "./gesture";
import { readNumber, stepNumber } from "./number";

/** What else to put on a box, such as its name. */
type Extras = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">;

/** What is being typed, until it is finished. It is in a ref so that handlers see it as it is now: Escape and then
 *  leaving the box must not use what was typed. */
function useDraft(value: string, use: (text: string) => void) {
  const draft = useRef<string>(undefined);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  function set(text: string | undefined) {
    draft.current = text;
    redraw();
  }
  function finish() {
    const text = draft.current;
    set(undefined);
    if (text !== undefined && text !== value) use(text);
  }
  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") finish();
    if (e.key !== "Escape") return;
    if (draft.current === undefined) e.currentTarget.blur();
    else set(undefined);
  }
  return { text: draft.current ?? value, set, finish, onKeyDown };
}

export interface NumberProps {
  param: ParamDefinition;
  value: number;
  store: DocumentStore;
  onChange: (value: number) => void;
}

/** `box` is for the <input>. Call `step` to go up or down by so many, any number of times, and then `stop`: together they
 *  are one step to undo. */
export function useNumber({ param, value, store, onChange }: NumberProps) {
  const gesture = useGesture(store);
  // The value now, even if that is newer than what is drawn
  const latest = useRef(value);
  latest.current = value;
  function change(next: number) {
    if (next === latest.current) return;
    latest.current = next;
    onChange(next);
  }
  const { text, set, finish, onKeyDown } = useDraft(plain(value), (typed) => {
    change(readNumber(typed, param) ?? latest.current);
  });
  function step(steps: number) {
    finish();
    gesture.start();
    change(stepNumber(latest.current, steps, param));
  }
  function press(e: KeyboardEvent<HTMLInputElement>) {
    const direction = { ArrowUp: 1, ArrowDown: -1 }[e.key];
    if (!direction || e.altKey || e.ctrlKey || e.metaKey) return onKeyDown(e);
    e.preventDefault();
    step(direction * (e.shiftKey ? 10 : 1));
  }

  const box: InputHTMLAttributes<HTMLInputElement> = {
    type: "text",
    // The number pad on a phone may have no minus sign
    inputMode: param.min === undefined ? "text" : "decimal",
    autoComplete: "off",
    value: text,
    onChange: (e) => set(e.target.value),
    onKeyDown: press,
    onKeyUp: (e) => { if (e.key === "ArrowUp" || e.key === "ArrowDown") gesture.stop(); },
    onBlur: () => { finish(); gesture.stop(); },
  };
  return { box, step, stop: gesture.stop };
}

export function NumberBox({ param, value, store, onChange, ...extras }: NumberProps & Extras) {
  return <input {...extras} {...useNumber({ param, value, store, onChange }).box} />;
}

export interface TextProps {
  value: string;
  /** Whether it can be used. */
  accepts: (text: string) => boolean;
  onChange: (value: string) => void;
}

export function TextBox({ value, accepts, onChange, ...extras }: TextProps & Extras) {
  const { text, set, finish, onKeyDown } = useDraft(value, (typed) => {
    const next = typed.trim();
    if (next !== value && accepts(next)) onChange(next);
  });
  return (
    <input
      {...extras} type="text" autoComplete="off" spellCheck={false} value={text}
      onChange={(e) => set(e.target.value)} onKeyDown={onKeyDown} onBlur={finish}
    />
  );
}
