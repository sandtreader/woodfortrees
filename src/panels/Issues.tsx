import type { Issue } from "../engine";
import { issueText } from "../graph/text";
import "./panels.css";
import { ProblemMark } from "./ProblemMark";

/** Nothing if there are none. */
export function Issues({ issues }: { issues: Issue[] }) {
  if (!issues.length) return null;
  return (
    <ul className="issues">
      {issues.map((issue, i) => (
        <li key={i} className={issue.severity}>
          {issue.severity !== "pending" && <ProblemMark severity={issue.severity} />}
          <span>{issueText(issue)}</span>
        </li>
      ))}
    </ul>
  );
}
