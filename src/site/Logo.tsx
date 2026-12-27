import "./logo.css";

/** A W that is a rising graph, with its trend. The line between them is the page's colour, to keep them apart. */
export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 32 32" aria-hidden="true">
      <path d="M3.5 13L10 27L16 11.5L22 20.5L28.5 3.5" stroke="var(--series-1)" strokeWidth="3.8" />
      <path d="M2.5 23.5L29.5 9.5" stroke="var(--page)" strokeWidth="4" />
      <path d="M2.5 23.5L29.5 9.5" stroke="var(--series-2)" strokeWidth="2.2" />
    </svg>
  );
}
