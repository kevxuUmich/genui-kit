import { useId, useRef, type ReactElement } from "react";
import { REST, useBotLoop } from "./use-bot-loop";

const VIEWBOX = "-132.6 -125.7 270.2 249.4";
const EYE_GAP = 6;

export function AgentMark(): ReactElement {
  const svgRef = useRef<SVGSVGElement>(null);
  useBotLoop(svgRef);
  const frame = REST;
  const mask = useId();
  return (
    <svg ref={svgRef} className="agent-mark" width="32" height="32" overflow="visible" viewBox={VIEWBOX} aria-hidden="true">
      <defs>
        <mask id={mask} maskUnits="userSpaceOnUse" x="-400" y="-400" width="800" height="800">
          <path data-p="fill" d={frame.silhouette} fill="#fff" />
          <path
            data-p="cut"
            d={frame.silhouette}
            fill="none"
            stroke="#000"
            strokeWidth={frame.strokeWidth + EYE_GAP * 2}
            strokeLinejoin="round"
          />
        </mask>
      </defs>
      <g data-p="rig">
        <g mask={`url(#${mask})`} fill="currentColor">
          <path data-p="eyeL" d={frame.leftEye} />
          <path data-p="eyeR" d={frame.rightEye} />
        </g>
        <path
          data-p="mark"
          d={frame.mark}
          fill="none"
          stroke="currentColor"
          strokeWidth={frame.strokeWidth}
          strokeLinejoin="miter"
        />
      </g>
    </svg>
  );
}
