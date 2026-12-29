import { useEffect, useId, useRef, useState } from "react";
import { writeCsv } from "../chart/csv";
import { fileName, type About } from "../chart/export";
import { toPng } from "../chart/png";
import { writeSvg } from "../chart/svg";
import type { Dataset } from "../engine";

type Make = (datasets: Dataset[], about: About) => Blob | Promise<Blob>;

const kinds: { extension: string; label: string; make: Make }[] = [
  { extension: "png", label: "PNG picture", make: (datasets, about) => toPng(writeSvg(datasets, about)) },
  { extension: "svg", label: "SVG picture", make: (datasets, about) => new Blob([writeSvg(datasets, about)], { type: "image/svg+xml" }) },
  { extension: "csv", label: "CSV data", make: (datasets, about) => new Blob([writeCsv(datasets, about)], { type: "text/csv" }) },
];

const problems = {
  "not copied": "Your browser wouldn't copy it. The link is the address at the top of the page.",
  "not made": "Your browser couldn't make that, so please try another.",
};

interface ExportMenuProps {
  datasets: Dataset[];
  /** Asked for only when it is needed. */
  about: () => About;
}

/** A button with a list: copying the link, then what the chart can be saved as. */
export function ExportMenu({ datasets, about }: ExportMenuProps) {
  const id = useId();
  const menu = useRef<HTMLDivElement>(null);
  const [outcome, setOutcome] = useState<"copied" | keyof typeof problems>();

  // Long enough to read that it worked. Closing the menu sooner clears the outcome, and so stops the timer
  useEffect(() => {
    if (outcome !== "copied") return;
    const timer = setTimeout(() => menu.current?.hidePopover(), 1000);
    return () => clearTimeout(timer);
  }, [outcome]);

  async function copy() {
    setOutcome(undefined);
    try {
      // Safari only allows this straight after the click, so nothing can be awaited before it.
      // There is no clipboard at all on plain http, which ends up below too
      await navigator.clipboard.writeText(about().address);
      setOutcome("copied");
    } catch (error) {
      console.error(error);
      setOutcome("not copied");
    }
  }

  async function save({ extension, make }: (typeof kinds)[number]) {
    setOutcome(undefined);
    try {
      download(await make(datasets, about()), fileName(datasets, extension));
      menu.current?.hidePopover();
    } catch (error) {
      console.error(error);
      setOutcome("not made");
    }
  }

  return (
    <>
      <button type="button" className="export" popoverTarget={id} disabled={!datasets.length}>Export</button>
      {/* The browser closes it on Escape or a click elsewhere */}
      <div
        id={id} ref={menu} popover="auto" className="export-menu"
        onToggle={(event) => event.newState === "closed" && setOutcome(undefined)}
      >
        {/* Around the button, as some screen readers don't notice changes marked inside one */}
        <div role="status">
          <button type="button" onClick={copy}>{outcome === "copied" ? "Link copied" : "Copy link"}</button>
        </div>
        <hr />
        {kinds.map((kind) => <button key={kind.extension} type="button" onClick={() => save(kind)}>{kind.label}</button>)}
        {outcome && outcome !== "copied" && <p role="alert">{problems[outcome]}</p>}
      </div>
    </>
  );
}

function download(file: Blob, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  // Safari may not have started yet
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
