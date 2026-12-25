const CROSS = "M4.5 4.5 L9.5 9.5 M9.5 4.5 L4.5 9.5";
const EXCLAMATION = "M7 4.5 V8.5 M7 10.4 V11.6";

/** Differs in shape as well as colour: a round sign for an error, and a triangle for a warning. */
export function ProblemMark({ severity }: { severity: "error" | "warning" }) {
  return (
    <svg className="problem-mark" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      {severity === "error" ? <circle cx="7" cy="7" r="6.5" /> : <path d="M7 0.5 L13.8 13 H0.2 Z" />}
      <path className="problem-sign" d={severity === "error" ? CROSS : EXCLAMATION} />
    </svg>
  );
}
