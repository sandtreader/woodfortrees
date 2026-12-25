// The Inspector's fields. What is typed takes effect on Enter or on leaving the field. Escape puts back the old value, and
// so does typing something that can't be used.

import { useEffect, useId, useReducer, useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import type { ParamDefinition } from "../engine";
import { plain } from "../engine/modules/helpers";
import type { DocumentStore } from "../model/store";
import { useGesture } from "./gesture";
import { readNumber, stepNumber } from "./number";

/** What is being typed, until it is finished. It is in a ref so that handlers see it as it is now: Escape and then
 *  leaving the field must not use what was typed. */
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

interface FieldProps {
  param: ParamDefinition;
  /** To go after the value, such as how long it is. */
  note?: string;
  /** Given the ids for the control and for what describes it. */
  children: (id: string, hint: string) => ReactNode;
}

function Field({ param, note, children }: FieldProps) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{param.label}</label>
      <div className="field-value">
        {children(id, `${id}-hint`)}
        {note && <span className="field-note">{note}</span>}
      </div>
      <p className="field-hint" id={`${id}-hint`}>{param.description}</p>
    </div>
  );
}

interface NumberFieldProps {
  param: ParamDefinition;
  value: number;
  note?: string;
  store: DocumentStore;
  onChange: (value: number) => void;
}

export function NumberField({ param, value, note, store, onChange }: NumberFieldProps) {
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

  return (
    <Field param={param} note={note}>
      {(id, hint) => (
        <>
          <input
            // The number pad on a phone may have no minus sign
            id={id} type="text" inputMode={param.min === undefined ? "text" : "decimal"} autoComplete="off"
            value={text} aria-describedby={hint}
            onChange={(e) => set(e.target.value)}
            onKeyDown={press}
            onKeyUp={(e) => { if (e.key === "ArrowUp" || e.key === "ArrowDown") gesture.stop(); }}
            onBlur={() => { finish(); gesture.stop(); }}
          />
          <StepButton label={`${param.label} down`} onStep={(times) => step(-times)} onLetGo={gesture.stop}>−</StepButton>
          <StepButton label={`${param.label} up`} onStep={step} onLetGo={gesture.stop}>+</StepButton>
        </>
      )}
    </Field>
  );
}

/** Before a button that is held down starts to repeat, and between repeats, in ms. */
const HOLD = 400;
const REPEAT = 60;

interface StepButtonProps {
  label: string;
  onStep: (times: number) => void;
  onLetGo: () => void;
  children: ReactNode;
}

/** Goes on stepping while it is held down. There are arrow keys for the keyboard, so Tab passes it by. */
function StepButton({ label, onStep, onLetGo, children }: StepButtonProps) {
  const timer = useRef<number>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function hold(e: PointerEvent<HTMLButtonElement>) {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const times = e.shiftKey ? 10 : 1;
    const repeat = () => {
      onStep(times);
      timer.current = window.setTimeout(repeat, REPEAT);
    };
    onStep(times);
    timer.current = window.setTimeout(repeat, HOLD);
  }
  function letGo() {
    clearTimeout(timer.current);
    onLetGo();
  }

  return (
    <button
      type="button" className="step" aria-label={label} tabIndex={-1}
      onPointerDown={hold} onPointerUp={letGo} onPointerCancel={letGo} onLostPointerCapture={letGo}
      // A screen reader may click with no pointer
      onClick={(e) => { if (!e.detail) { onStep(1); onLetGo(); } }}
    >
      {children}
    </button>
  );
}

interface TextFieldProps {
  param: ParamDefinition;
  value: string;
  /** Whether it can be used. */
  accepts: (text: string) => boolean;
  onChange: (value: string) => void;
}

export function TextField({ param, value, accepts, onChange }: TextFieldProps) {
  const { text, set, finish, onKeyDown } = useDraft(value, (typed) => {
    const next = typed.trim();
    if (next !== value && accepts(next)) onChange(next);
  });
  return (
    <Field param={param}>
      {(id, hint) => (
        <input
          id={id} type="text" autoComplete="off" spellCheck={false} value={text} aria-describedby={hint}
          onChange={(e) => set(e.target.value)} onKeyDown={onKeyDown} onBlur={finish}
        />
      )}
    </Field>
  );
}

interface ChoiceFieldProps {
  param: ParamDefinition;
  value: string;
  onChange: (value: string) => void;
}

export function ChoiceField({ param, value, onChange }: ChoiceFieldProps) {
  const options = param.options ?? [];
  return (
    <Field param={param}>
      {(id, hint) => (
        <select id={id} value={value} aria-describedby={hint} onChange={(e) => onChange(e.target.value)}>
          {!options.includes(value) && <option>{value}</option>}
          {options.map((option) => <option key={option}>{option}</option>)}
        </select>
      )}
    </Field>
  );
}
