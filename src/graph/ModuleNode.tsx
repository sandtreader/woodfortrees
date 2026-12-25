import { Handle, Position, type NodeProps } from "@xyflow/react";
import { memo } from "react";
import { ProblemMark } from "../panels/ProblemMark";
import type { FlowNode } from "./flow";

export const ModuleNode = memo(function ModuleNode({ data }: NodeProps<FlowNode>) {
  const { title, detail, problem, hasInput, hasOutput } = data;
  return (
    <div className={problem ? "module has-problem" : "module"} title={problem?.text ?? title}>
      {hasInput && <Handle type="target" position={Position.Left} />}
      <div className="module-text">
        <div className="module-title">{title}</div>
        {detail && <div className="module-detail">{detail}</div>}
      </div>
      {problem && <ProblemMark severity={problem.severity} />}
      {hasOutput && <Handle type="source" position={Position.Right} />}
    </div>
  );
});
