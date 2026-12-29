import { cutToFit } from "../chart/svg";
import { hasPort } from "../graph/ports";
import { nodeText } from "../graph/text";
import type { Catalogue } from "../model/catalogue";
import type { PlacedNode, Point } from "../model/document";
import { arrange, NODE } from "../model/layout";
import { readAddress } from "../model/read-address";
import "./node-picture.css";

/** Room round the edge, in px. */
const EDGE = 12;
/** The least it may shrink to, as a share of its size, for the text to stay readable. */
const LEAST = 0.7;
// In px, as in graph.css, with the lines round them
/** Between the edge of a box and its text. */
const PADDING = 13;
/** From the middle of a handle to its outside. */
const HANDLE = 5;
/** Half the line round a handle, as SVG draws half of it outside the circle. */
const HALF_LINE = 0.75;

interface NodePictureProps {
  /** What follows /plot/ in the graph's address. */
  path: string;
  catalogue: Catalogue;
}

/** The node graph of an address, as the editor would first show it. Only a picture, so it needs no JavaScript. Put it in
 *  a .node-picture-box, which scrolls if there isn't room for it. */
export function NodePicture({ path, catalogue }: NodePictureProps) {
  const { nodes, edges } = arrange(readAddress(path, catalogue).graph);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const wires = edges.map((e) => ({ ...e, from: byId.get(e.source)!, to: byId.get(e.target)! }));
  const title = (node: PlacedNode) => nodeText(node, catalogue).title;
  const label = wires.map(({ from, to, disabled }) => `${title(from)} into ${title(to)}${disabled ? " (off)" : ""}`).join(", ");

  // The first box is at 0, 0
  const width = Math.max(...nodes.map((n) => n.position.x)) + NODE.width + 2 * EDGE;
  const height = Math.max(...nodes.map((n) => n.position.y)) + NODE.height + 2 * EDGE;
  return (
    <svg
      className="node-picture" role="img" aria-label={`Node graph: ${label}`}
      width={width} height={height} viewBox={`${-EDGE} ${-EDGE} ${width} ${height}`}
      style={{ minWidth: Math.round(LEAST * width) }}
    >
      {wires.map(({ id, from, to, disabled }) => (
        <path key={id} className={disabled ? "picture-wire is-off" : "picture-wire"} d={wirePath(from.position, to.position)} />
      ))}
      {nodes.map((n) => <Box key={n.id} node={n} {...nodeText(n, catalogue)} />)}
    </svg>
  );
}

function Box({ node, title, detail }: { node: PlacedNode; title: string; detail: string }) {
  const { x, y } = node.position;
  const middle = y + NODE.height / 2;
  const room = NODE.width - 2 * PADDING;
  const handle = { className: "picture-handle", cy: middle, r: HANDLE - HALF_LINE };
  return (
    <>
      <rect className="picture-node" x={x} y={y} width={NODE.width} height={NODE.height} rx={6} />
      <text className="picture-title" x={x + PADDING} y={middle + (detail ? -2.5 : 4.5)}>{cutToFit(title, 13, room)}</text>
      {detail && <text className="picture-detail" x={x + PADDING} y={middle + 12}>{cutToFit(detail, 11, room)}</text>}
      {hasPort(node.type, "input") && <circle {...handle} cx={x} />}
      {hasPort(node.type, "output") && <circle {...handle} cx={x + NODE.width} />}
    </>
  );
}

/** From the right of one box to the left of another. Between the outsides of their handles it is ReactFlow's curve, or
 *  the one it has for wires that go to the right. These all do, as an address can't have loops in it. */
function wirePath(from: Point, to: Point): string {
  const start = { x: from.x + NODE.width, y: from.y + NODE.height / 2 };
  const end = { x: to.x, y: to.y + NODE.height / 2 };
  const halfway = (start.x + end.x) / 2;
  const curve = `${halfway},${start.y} ${halfway},${end.y} ${end.x - HANDLE},${end.y}`;
  return `M${start.x},${start.y} H${start.x + HANDLE} C${curve} L${end.x},${end.y}`;
}
