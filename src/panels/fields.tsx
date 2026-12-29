// The Inspector's fields: a label, a control, and what it is for.

import { useEffect, useId, useRef, type PointerEvent, type ReactNode } from "react";
import type { ParamDefinition } from "../engine";
import { TextBox, useNumber, type NumberProps, type TextProps } from "./boxes";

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

export function NumberField({ note, ...props }: NumberProps & { note?: string }) {
  const { param } = props;
  const { box, step, stop } = useNumber(props);
  return (
    <Field param={param} note={note}>
      {(id, hint) => (
        <>
          <input id={id} aria-describedby={hint} {...box} />
          <StepButton label={`${param.label} down`} onStep={(times) => step(-times)} onLetGo={stop}>−</StepButton>
          <StepButton label={`${param.label} up`} onStep={step} onLetGo={stop}>+</StepButton>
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

export function TextField({ param, ...props }: TextProps & { param: ParamDefinition }) {
  return <Field param={param}>{(id, hint) => <TextBox id={id} aria-describedby={hint} {...props} />}</Field>;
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
